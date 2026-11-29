import { existsSync } from 'node:fs';
import path from 'node:path';

export const APP_CONFIG = Symbol('APP_CONFIG');

export type SmsProvider = 'console';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtAccessTtlSeconds: number;
  refreshTtlDays: number;
  otpPepper: string;
  /** Clave para derivar el token de renovación sucesor (R2). Distinta de JWT_SECRET y OTP_PEPPER. */
  refreshDerivationKey: string;
  smsProvider: SmsProvider;
  corsOrigins: string[];
}

/** Carga el .env de la raíz del repositorio si existe (solo en local; en la nube se usan variables reales). */
export function loadDotEnv(): void {
  const file = path.resolve(__dirname, '../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

const DEV_DATABASE_URL = 'postgres://superapp:superapp@localhost:5432/superapp';

/** Entornos en los que se aceptan valores de desarrollo. Tiene que indicarse de forma explícita. */
const DEV_ENVIRONMENTS = new Set(['development', 'test']);

/** Segundos en los que un token de renovación ya rotado puede repetirse con el mismo resultado. */
export const REFRESH_GRACE_SECONDS = 30;

/**
 * Lee y valida la configuración. Falla de forma segura: si NODE_ENV no es "development" ni "test"
 * (también si no está definido), se trata como producción y todo es obligatorio.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? '';
  const devMode = DEV_ENVIRONMENTS.has(nodeEnv);
  const where = nodeEnv ? `NODE_ENV=${nodeEnv}` : 'NODE_ENV sin definir';

  /** Variable con valor de desarrollo: obligatoria fuera de development y test. */
  const devOnly = (name: string, devDefault: string): string => {
    const value = env[name];
    if (value !== undefined && value !== '') return value;
    if (devMode) return devDefault;
    throw new Error(`Falta la variable de entorno ${name} (${where}; los valores de desarrollo solo se usan con NODE_ENV=development o test)`);
  };

  /** Variable con un valor por defecto válido en cualquier entorno. Tiene que ser un entero positivo. */
  const positiveInt = (name: string, fallback: number): number => {
    const raw = env[name];
    if (raw === undefined || raw === '') return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} debe ser un entero positivo`);
    return value;
  };

  const jwtSecret = devOnly('JWT_SECRET', 'solo-desarrollo-jwt-secret-no-usar-en-produccion');
  const otpPepper = devOnly('OTP_PEPPER', 'solo-desarrollo-otp-pepper-no-usar-en-produccion');
  const refreshDerivationKey = devOnly(
    'REFRESH_DERIVATION_KEY',
    'solo-desarrollo-refresh-derivation-key-no-usar-en-produccion',
  );
  if (!devMode) {
    const secrets: [string, string][] = [
      ['JWT_SECRET', jwtSecret],
      ['OTP_PEPPER', otpPepper],
      ['REFRESH_DERIVATION_KEY', refreshDerivationKey],
    ];
    for (const [name, value] of secrets) {
      if (value.length < 32 || value === 'cambia-esto') {
        throw new Error(`${name} debe tener al menos 32 caracteres aleatorios fuera de desarrollo`);
      }
    }
    // Cada secreto protege una cosa distinta: si se filtra uno, no deben caer los demás.
    if (new Set(secrets.map(([, value]) => value)).size !== secrets.length) {
      throw new Error('JWT_SECRET, OTP_PEPPER y REFRESH_DERIVATION_KEY tienen que ser distintos');
    }
  }

  const config: AppConfig = {
    nodeEnv,
    port: positiveInt('PORT', 3000),
    databaseUrl: devOnly('DATABASE_URL', DEV_DATABASE_URL),
    jwtSecret,
    jwtAccessTtlSeconds: positiveInt('JWT_ACCESS_TTL_SECONDS', 900),
    refreshTtlDays: positiveInt('REFRESH_TTL_DAYS', 60),
    otpPepper,
    refreshDerivationKey,
    smsProvider: 'console',
    corsOrigins: devOnly('CORS_ORIGINS', 'http://localhost:8081')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };

  const smsProvider = devOnly('SMS_PROVIDER', 'console');
  if (smsProvider !== 'console') {
    throw new Error(`SMS_PROVIDER desconocido: ${smsProvider}. Proveedor real pendiente (ver docs/DECISIONS.md)`);
  }
  if (!devMode) {
    throw new Error('SMS_PROVIDER=console solo se permite con NODE_ENV=development o test');
  }

  return config;
}

/** Solo la URL de la base de datos, con la misma regla (para el script de migraciones). */
export function loadDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.DATABASE_URL;
  if (value) return value;
  if (DEV_ENVIRONMENTS.has(env.NODE_ENV ?? '')) return DEV_DATABASE_URL;
  throw new Error('Falta la variable de entorno DATABASE_URL (los valores de desarrollo solo se usan con NODE_ENV=development o test)');
}
