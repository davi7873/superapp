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
  smsProvider: SmsProvider;
  corsOrigins: string[];
}

/** Carga el .env de la raíz del repositorio si existe (solo en local; en la nube se usan variables reales). */
export function loadDotEnv(): void {
  const file = path.resolve(__dirname, '../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

const DEV_DATABASE_URL = 'postgres://superapp:superapp@localhost:5432/superapp';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';

  // En desarrollo hay valores por defecto para arrancar sin configurar nada; en producción todo es obligatorio.
  const read = (name: string, devDefault: string): string => {
    const value = env[name];
    if (value !== undefined && value !== '') return value;
    if (!isProd) return devDefault;
    throw new Error(`Falta la variable de entorno ${name}`);
  };

  const jwtSecret = read('JWT_SECRET', 'solo-desarrollo-jwt-secret-no-usar-en-produccion');
  const otpPepper = read('OTP_PEPPER', 'solo-desarrollo-otp-pepper-no-usar-en-produccion');
  if (isProd) {
    for (const [name, value] of [['JWT_SECRET', jwtSecret], ['OTP_PEPPER', otpPepper]]) {
      if (value.length < 32 || value === 'cambia-esto') {
        throw new Error(`${name} debe tener al menos 32 caracteres aleatorios en producción`);
      }
    }
  }

  const smsProvider = read('SMS_PROVIDER', 'console');
  if (smsProvider !== 'console') {
    throw new Error(`SMS_PROVIDER desconocido: ${smsProvider}. Proveedor real pendiente (ver docs/DECISIONS.md)`);
  }
  if (isProd && smsProvider === 'console') {
    throw new Error('SMS_PROVIDER=console solo se permite en desarrollo');
  }

  return {
    nodeEnv,
    port: Number(read('PORT', '3000')),
    databaseUrl: read('DATABASE_URL', DEV_DATABASE_URL),
    jwtSecret,
    jwtAccessTtlSeconds: Number(read('JWT_ACCESS_TTL_SECONDS', '900')),
    refreshTtlDays: Number(read('REFRESH_TTL_DAYS', '60')),
    otpPepper,
    smsProvider,
    corsOrigins: read('CORS_ORIGINS', 'http://localhost:8081')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
