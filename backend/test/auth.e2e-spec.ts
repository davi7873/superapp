// Prueba el flujo de login completo contra una PostgreSQL real (docker compose up -d o el servicio de CI).
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, configureApp } from '../src/app.module';
import { SMS_SENDER, SmsSender } from '../src/auth/sms';
import { loadConfig, loadDotEnv } from '../src/config/config';
import { migrate } from '../src/database/migrate';

describe('Login por teléfono (e2e)', () => {
  let app: INestApplication;
  const sent: { phone: string; code: string }[] = [];
  const fakeSms: SmsSender = {
    sendCode: async (phone, code) => {
      sent.push({ phone, code });
    },
  };
  // Móvil español aleatorio para no chocar con ejecuciones anteriores.
  const localNumber = `6${Math.floor(Math.random() * 1e8).toString().padStart(8, '0')}`;
  const phone = `+34${localNumber}`;

  beforeAll(async () => {
    loadDotEnv();
    await migrate(loadConfig().databaseUrl, undefined, () => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_SENDER)
      .useValue(fakeSms)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('responde al chequeo de salud', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });

  it('alta, perfil, renovación y cierre de sesión', async () => {
    const server = app.getHttpServer();

    const codeRes = await request(server).post('/auth/code').send({ phone: localNumber }).expect(200);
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

    const refreshed = await request(server)
      .post('/auth/refresh')
      .send({ refreshToken: ok.body.refreshToken })
      .expect(200);
    // El token de renovación antiguo queda revocado (rotación).
    await request(server).post('/auth/refresh').send({ refreshToken: ok.body.refreshToken }).expect(401);

    await request(server).post('/auth/logout').send({ refreshToken: refreshed.body.refreshToken }).expect(204);
    await request(server).post('/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(401);
  });
});
