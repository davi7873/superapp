import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { UserRow } from '../users/users.repository';

export interface PhoneVerification {
  id: string;
  phone: string;
  code_hash: string;
  attempts: number;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly db: DatabaseService) {}

  async recentCodes(phone: string, since: Date): Promise<{ count: number; last: Date | null }> {
    const { rows } = await this.db.query<{ count: string; last: Date | null }>(
      'SELECT count(*) AS count, max(created_at) AS last FROM phone_verifications WHERE phone = $1 AND created_at > $2',
      [phone, since],
    );
    return { count: Number(rows[0].count), last: rows[0].last };
  }

  /** Crea un código nuevo e invalida los anteriores del mismo teléfono. */
  async createVerification(phone: string, codeHash: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      'UPDATE phone_verifications SET consumed_at = now() WHERE phone = $1 AND consumed_at IS NULL',
      [phone],
    );
    await this.db.query(
      'INSERT INTO phone_verifications (phone, code_hash, expires_at) VALUES ($1, $2, $3)',
      [phone, codeHash, expiresAt],
    );
  }

  async findActiveVerification(phone: string): Promise<PhoneVerification | null> {
    const { rows } = await this.db.query<PhoneVerification>(
      `SELECT id, phone, code_hash, attempts FROM phone_verifications
       WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1`,
      [phone],
    );
    return rows[0] ?? null;
  }

  /** Suma un intento de forma atómica. Devuelve false si ya se agotaron. */
  async claimAttempt(id: string, maxAttempts: number): Promise<boolean> {
    const { rowCount } = await this.db.query(
      'UPDATE phone_verifications SET attempts = attempts + 1 WHERE id = $1 AND attempts < $2',
      [id, maxAttempts],
    );
    return rowCount === 1;
  }

  /** Marca el código como usado. Devuelve false si otra petición lo usó antes. */
  async consumeVerification(id: string): Promise<boolean> {
    const { rowCount } = await this.db.query(
      'UPDATE phone_verifications SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL',
      [id],
    );
    return rowCount === 1;
  }

  async upsertUserByPhone(phone: string): Promise<{ user: UserRow; created: boolean }> {
    const { rows } = await this.db.query<UserRow & { created: boolean }>(
      `INSERT INTO users (phone) VALUES ($1)
       ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
       RETURNING id, phone, display_name, locale, timezone, (xmax = 0) AS created`,
      [phone],
    );
    const { created, ...user } = rows[0];
    return { user, created };
  }

  async storeRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [userId, tokenHash, expiresAt],
    );
  }

  /**
   * Rota un token de renovación. Devuelve el usuario y la hora de la rotación, o null si no es válido.
   *
   * - Token activo: lo revoca y guarda su sucesor (successorHash) en la misma transacción.
   * - Token ya rotado hace como mucho graceSeconds, con el sucesor esperado aún activo: devuelve la hora
   *   de aquella rotación para que el servicio responda exactamente lo mismo (la respuesta pudo perderse).
   * - Cualquier otro caso (caducado, cerrado con logout, fuera del margen, sucesor ya usado): null.
   *
   * Dos peticiones simultáneas con el mismo token se ejecutan una detrás de otra gracias al bloqueo de
   * fila: la segunda ve la rotación ya hecha y entra por el margen. Por eso hay DOS consultas: la primera
   * bloquea y lee solo el token; la segunda lee el sucesor. Con una sola consulta (JOIN + FOR UPDATE),
   * PostgreSQL relee la fila del token tras el bloqueo pero conserva la foto anterior del sucesor, que
   * aún no existía, y la segunda petición se rechazaba (test e2e "dos renovaciones simultáneas").
   */
  async rotateRefreshToken(
    tokenHash: string,
    successorHash: string,
    ttlDays: number,
    graceSeconds: number,
  ): Promise<{ userId: string; rotatedAt: Date } | null> {
    return this.db.transaction(async (tx) => {
      // 1. Bloquear el token. Si otra petición lo está rotando, se espera aquí a que termine.
      const { rows } = await tx.query<{
        id: string;
        user_id: string;
        revoked_at: Date | null;
        replaced_by: string | null;
        active: boolean;
        within_grace: boolean;
        now: Date;
      }>(
        `SELECT id, user_id, revoked_at, replaced_by,
                (revoked_at IS NULL AND expires_at > now()) AS active,
                (revoked_at IS NOT NULL AND revoked_at >= now() - make_interval(secs => $2)) AS within_grace,
                now() AS now
           FROM refresh_tokens
          WHERE token_hash = $1
          FOR UPDATE`,
        [tokenHash, graceSeconds],
      );
      const token = rows[0];
      if (!token) return null;

      if (token.active) {
        // now() es la hora de inicio de la transacción: la misma en todas estas consultas.
        const inserted = await tx.query<{ id: string }>(
          `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, now() + make_interval(days => $3)) RETURNING id`,
          [token.user_id, successorHash, ttlDays],
        );
        await tx.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [
          token.id,
          inserted.rows[0].id,
        ]);
        return { userId: token.user_id, rotatedAt: token.now };
      }

      if (!token.within_grace || !token.replaced_by || !token.revoked_at) return null;

      // 2. Leer el sucesor en una consulta aparte: ve lo último confirmado, incluida la rotación que
      //    acaba de hacer una petición simultánea.
      const successor = await tx.query<{ token_hash: string; active: boolean }>(
        'SELECT token_hash, (revoked_at IS NULL AND expires_at > now()) AS active FROM refresh_tokens WHERE id = $1',
        [token.replaced_by],
      );
      const next = successor.rows[0];
      const replayAllowed = next !== undefined && next.token_hash === successorHash && next.active;
      return replayAllowed ? { userId: token.user_id, rotatedAt: token.revoked_at } : null;
    });
  }

  /**
   * Cierre de sesión: revoca el token y, si ya se había rotado, también su sucesor. Así se cierra la
   * sesión aunque la app no llegara a recibir el token nuevo (la respuesta de la renovación se perdió).
   */
  async revokeForLogout(tokenHash: string): Promise<void> {
    await this.db.query(
      `UPDATE refresh_tokens SET revoked_at = now()
        WHERE revoked_at IS NULL
          AND (token_hash = $1 OR id = (SELECT replaced_by FROM refresh_tokens WHERE token_hash = $1))`,
      [tokenHash],
    );
  }
}
