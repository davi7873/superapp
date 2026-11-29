import { loadConfig } from './config';

describe('loadConfig', () => {
  it('arranca en desarrollo sin variables', () => {
    const config = loadConfig({});
    expect(config.port).toBe(3000);
    expect(config.smsProvider).toBe('console');
  });

  it('en producción exige las variables', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow('Falta la variable de entorno');
  });

  it('en producción rechaza secretos cortos', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'corto',
        OTP_PEPPER: 'x'.repeat(40),
        SMS_PROVIDER: 'console',
      }),
    ).toThrow('JWT_SECRET');
  });

  it('en producción no permite el SMS de consola', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'x'.repeat(40),
        OTP_PEPPER: 'y'.repeat(40),
        SMS_PROVIDER: 'console',
      }),
    ).toThrow('solo se permite en desarrollo');
  });
});
