// Prueba el flujo de login completo contra una PostgreSQL real (docker compose up -d o el servicio de CI).
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import { AppModule, configureApp } from '../src/app.module';
import { SMS_SENDER, SmsSender } from '../src/auth/sms';
import { hashToken } from '../src/auth/tokens';
import { loadDatabaseUrl, loadDotEnv } from '../src/config/config';
import { DatabaseService } from '../src/database/database.service';
import { migrate } from '../src/database/migrate';

interface Session {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

describe('Login por teléfono (e2e)', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  const sent: { phone: string; code: string }[] = [];
  const fakeSms: SmsSender = {
    sendCode: async (phone, code) => {
      sent.push({ phone, code });
    },
  };

  /** Móvil español aleatorio para no chocar con ejecuciones anteriores. */
  const randomLocalNumber = () => `6${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`;

  /** Alta completa con un teléfono nuevo. */
  async function signIn(): Promise<Session> {
    const local = randomLocalNumber();
    const { body } = await request(server).post('/auth/code').send({ phone: local }).expect(200);
    const code = sent.find((s) => s.phone === body.phone)?.code;
    const res = await request(server).post('/auth/verify').send({ phone: body.phone, code }).expect(200);
    return res.body as Session;
  }

  const refresh = (refreshToken: string) => request(server).post('/auth/refresh').send({ refreshToken });

  beforeAll(async () => {
    loadDotEnv();
    await migrate(loadDatabaseUrl(), undefined, () => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_SENDER)
      .useValue(fakeSms)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    // Escucha una sola vez: así supertest puede lanzar peticiones simultáneas contra el mismo servidor.
    await app.listen(0);
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('responde al chequeo de salud', async () => {
    await request(server).get('/health').expect(200, { status: 'ok' });
  });

  it('alta, perfil, renovación con margen y cierre de sesión', async () => {
    const local = randomLocalNumber();
    const phone = `+34${local}`;

    const codeRes = await request(server).post('/auth/code').send({ phone: local }).expect(200);
    expect(codeRes.body.phone).toBe(phone);
    const code = sent.find((s) => s.phone === phone)?.code;
    expect(code).toMatch(/^\d{6}$/);

    const wrong = code === '000000' ? '111111' : '000000';
    const bad = await request(server).post('/auth/verify').send({ phone, code: wrong }).expect(401);
    expect(bad.body.code).toBe('auth.code_invalid');

    const ok = await request(server).post('/auth/verify').send({ phone, code }).expect(200);
    expect(ok.body.isNewUser).toBe(true);
    expect(ok.body.user.displayName).toBeNull();

    // El código ya no sirve una segunda vez.
    await request(server).post('/auth/verify').send({ phone, code }).expect(401);

    const auth = { Authorization: `Bearer ${ok.body.accessToken}` };
    await request(server).get('/me').expect(401);
    const updated = await request(server).patch('/me').set(auth).send({ displayName: '  Ana  ' }).expect(200);
    expect(updated.body.displayName).toBe('Ana');

    // Rotación: token nuevo distinto del anterior.
    const first = await refresh(ok.body.refreshToken).expect(200);
    expect(first.body.refreshToken).not.toBe(ok.body.refreshToken);

    // Dentro del margen, repetir con el token anterior da exactamente lo mismo (la respuesta pudo perderse).
    const replay = await refresh(ok.body.refreshToken).expect(200);
    expect(replay.body).toEqual(first.body);
    await request(server).get('/me').set({ Authorization: `Bearer ${replay.body.accessToken}` }).expect(200);

    // Una vez usado el sucesor, el token anterior ya no vale aunque siga dentro del margen.
    const second = await refresh(first.body.refreshToken).expect(200);
    await refresh(ok.body.refreshToken).expect(401);

    await request(server).post('/auth/logout').send({ refreshToken: second.body.refreshToken }).expect(204);
    await refresh(second.body.refreshToken).expect(401);
  });

  it('fuera del margen de 30 s el token anterior se rechaza y el nuevo sigue valiendo', async () => {
    const session = await signIn();
    const rotated = await refresh(session.refreshToken).expect(200);

    // Simula que la rotación ocurrió hace 31 segundos.
    await app
      .get(DatabaseService)
      .query("UPDATE refresh_tokens SET revoked_at = revoked_at - interval '31 seconds' WHERE token_hash = $1", [
        hashToken(session.refreshToken),
      ]);

    const late = await refresh(session.refreshToken).expect(401);
    expect(late.body.code).toBe('auth.session_expired');
    await refresh(rotated.body.refreshToken).expect(200);
  });

  it('cerrar sesión con el token anterior revoca también el que lo sustituyó', async () => {
    const session = await signIn();
    const rotated = await refresh(session.refreshToken).expect(200);

    // La app no recibió el token nuevo y cierra sesión con el que tenía.
    await request(server).post('/auth/logout').send({ refreshToken: session.refreshToken }).expect(204);

    await refresh(rotated.body.refreshToken).expect(401);
    await refresh(session.refreshToken).expect(401);
  });

  it('dos renovaciones simultáneas con el mismo token reciben la misma respuesta', async () => {
    const session = await signIn();
    const tokenHash = hashToken(session.refreshToken);

    // Carrera determinista: el test bloquea la fila del token, lanza las dos renovaciones, espera a que
    // ambas estén bloqueadas en PostgreSQL y suelta el bloqueo. Una rota y la otra tiene que esperar.
    const blocker = new Client({ connectionString: loadDatabaseUrl() });
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE', [tokenHash]);

      const pending = Promise.all([refresh(session.refreshToken), refresh(session.refreshToken)]);
      // Se sondea desde otra conexión: dentro de una transacción pg_stat_activity no se actualiza.
      await waitForLockWaiters(app.get(DatabaseService), 2);
      await blocker.query('COMMIT');

      const [a, b] = await pending;
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(b.body).toEqual(a.body);
    } finally {
      await blocker.end();
    }

    // Solo se creó un sucesor, y la sesión resultante funciona.
    const { rows } = await app
      .get(DatabaseService)
      .query<{ n: string }>(
        'SELECT count(*) AS n FROM refresh_tokens WHERE user_id = (SELECT user_id FROM refresh_tokens WHERE token_hash = $1)',
        [tokenHash],
      );
    expect(Number(rows[0].n)).toBe(2); // el original y un único sucesor
  }, 20_000);
});

/** Espera a que haya `count` sesiones de PostgreSQL esperando un bloqueo de fila. */
async function waitForLockWaiters(db: DatabaseService, count: number): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const { rows } = await db.query<{ n: string }>(
      "SELECT count(*) AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
    );
    if (Number(rows[0].n) >= count) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  const { rows } = await db.query(
    'SELECT state, wait_event_type, wait_event, left(query, 60) AS query FROM pg_stat_activity WHERE datname = current_database()',
  );
  throw new Error(`No llegaron a esperar ${count} peticiones al bloqueo: ${JSON.stringify(rows)}`);
}
