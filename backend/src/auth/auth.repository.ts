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

  /** Revoca el token si es válido y devuelve su usuario (rotación: cada token se usa una sola vez). */
  async revokeIfValid(tokenHash: string): Promise<string | null> {
    const { rows } = await this.db.query<{ user_id: string }>(
      `UPDATE refresh_tokens SET revoked_at = now()
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [tokenHash],
    );
    return rows[0]?.user_id ?? null;
  }
}
