// Utilidades criptográficas. Solo se usa node:crypto (librería probada); nada de criptografía propia.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Código de 6 cifras generado con un generador criptográficamente seguro. */
export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** HMAC del código, ligado al teléfono. La clave (pepper) no está en la base de datos. */
export function hashOtp(pepper: string, phone: string, code: string): string {
  return createHmac('sha256', pepper).update(`${phone}:${code}`).digest('hex');
}

/** Comparación en tiempo constante de dos hashes en hexadecimal. */
export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Token de renovación: 256 bits aleatorios. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hash del token de renovación para guardarlo (el token tiene entropía suficiente, no necesita sal). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Token que sustituye a `previous` al rotar. Es determinista (HMAC con una clave del servidor) para que,
 * si la misma renovación se repite dentro del margen, la respuesta sea idéntica sin guardar tokens en claro.
 * Sin la clave no se puede calcular, así que conocer el token anterior no basta para obtener el siguiente.
 */
export function deriveRefreshToken(serverKey: string, previous: string): string {
  return createHmac('sha256', serverKey).update(`refresh-rotation:${previous}`).digest('base64url');
}
