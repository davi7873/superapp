import { loadConfig, loadDatabaseUrl } from './config';

const STRONG = {
  DATABASE_URL: 'postgres://x',
  JWT_SECRET: 'x'.repeat(40),
  OTP_PEPPER: 'y'.repeat(40),
  REFRESH_DERIVATION_KEY: 'z'.repeat(40),
  CORS_ORIGINS: 'https://app.ejemplo.com',
};

describe('loadConfig', () => {
  it.each(['development', 'test'])('con NODE_ENV=%s arranca sin variables', (nodeEnv) => {
    const config = loadConfig({ NODE_ENV: nodeEnv });
    expect(config.port).toBe(3000);
    expect(config.smsProvider).toBe('console');
    expect(config.corsOrigins).toEqual(['http://localhost:8081']);
  });

  // Fallo seguro: sin NODE_ENV explícito de desarrollo no hay valores por defecto.
  it.each([
    ['sin NODE_ENV', {}],
    ['NODE_ENV vacío', { NODE_ENV: '' }],
    ['NODE_ENV=production', { NODE_ENV: 'production' }],
    ['NODE_ENV=staging', { NODE_ENV: 'staging' }],
    ['NODE_ENV=Development (mayúscula)', { NODE_ENV: 'Development' }],
    ['NODE_ENV=dev', { NODE_ENV: 'dev' }],
  ])('%s no usa valores de desarrollo', (_name, env) => {
    expect(() => loadConfig(env)).toThrow('Falta la variable de entorno');
  });

  it('fuera de desarrollo exige también CORS_ORIGINS', () => {
    const sinCors: Record<string, string> = { ...STRONG };
    delete sinCors.CORS_ORIGINS;
    expect(() => loadConfig({ NODE_ENV: 'production', ...sinCors, SMS_PROVIDER: 'console' })).toThrow(
      'CORS_ORIGINS',
    );
  });

  it('fuera de desarrollo rechaza secretos cortos o de ejemplo', () => {
    expect(() => loadConfig({ ...STRONG, JWT_SECRET: 'corto', SMS_PROVIDER: 'console' })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...STRONG, OTP_PEPPER: 'cambia-esto', SMS_PROVIDER: 'console' })).toThrow(
      'OTP_PEPPER',
    );
  });

  it('la clave de derivación de tokens es obligatoria fuera de desarrollo', () => {
    const sinClave: Record<string, string> = { ...STRONG };
    delete sinClave.REFRESH_DERIVATION_KEY;
    expect(() => loadConfig({ NODE_ENV: 'production', ...sinClave, SMS_PROVIDER: 'console' })).toThrow(
      'REFRESH_DERIVATION_KEY',
    );
    expect(() => loadConfig({ ...STRONG, REFRESH_DERIVATION_KEY: 'corta', SMS_PROVIDER: 'console' })).toThrow(
      'REFRESH_DERIVATION_KEY debe tener al menos 32',
    );
  });

  it('la clave de derivación no puede reutilizar JWT_SECRET ni OTP_PEPPER', () => {
    for (const reused of [STRONG.JWT_SECRET, STRONG.OTP_PEPPER]) {
      expect(() => loadConfig({ ...STRONG, REFRESH_DERIVATION_KEY: reused, SMS_PROVIDER: 'console' })).toThrow(
        'tienen que ser distintos',
      );
    }
  });

  it('en desarrollo la clave de derivación tiene valor propio, distinto de JWT_SECRET', () => {
    const config = loadConfig({ NODE_ENV: 'development' });
    expect(config.refreshDerivationKey).toBeTruthy();
    expect(config.refreshDerivationKey).not.toBe(config.jwtSecret);
  });

  it('fuera de desarrollo no permite el SMS de consola', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', ...STRONG, SMS_PROVIDER: 'console' })).toThrow(
      'solo se permite con NODE_ENV=development o test',
    );
    expect(() => loadConfig({ ...STRONG, SMS_PROVIDER: 'console' })).toThrow('solo se permite');
  });

  it('rechaza números no válidos en lugar de arrancar con NaN', () => {
    expect(() => loadConfig({ NODE_ENV: 'development', PORT: 'abc' })).toThrow('PORT');
    expect(() => loadConfig({ NODE_ENV: 'development', JWT_ACCESS_TTL_SECONDS: '-5' })).toThrow(
      'JWT_ACCESS_TTL_SECONDS',
    );
  });
});

describe('loadDatabaseUrl', () => {
  it('usa la URL local solo en development o test', () => {
    expect(loadDatabaseUrl({ NODE_ENV: 'development' })).toContain('localhost');
    expect(() => loadDatabaseUrl({})).toThrow('DATABASE_URL');
    expect(() => loadDatabaseUrl({ NODE_ENV: 'production' })).toThrow('DATABASE_URL');
  });

  it('respeta la variable si existe', () => {
    expect(loadDatabaseUrl({ DATABASE_URL: 'postgres://prod' })).toBe('postgres://prod');
  });
});
