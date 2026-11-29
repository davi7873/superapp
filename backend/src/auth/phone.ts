import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';

/** Devuelve el teléfono en formato E.164 (+34612345678) o null si no es válido. */
export function normalizePhone(input: string, defaultCountry: CountryCode = 'ES'): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}
