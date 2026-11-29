import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'superapp.refreshToken';

// Móvil: llavero del sistema (Keychain / Keystore).
// Web: localStorage de momento. PENDIENTE DE REVISIÓN HUMANA antes de producción: en web lo seguro es
// una cookie httpOnly emitida por el backend (ver docs/DECISIONS.md).
export async function getRefreshToken(): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
  return SecureStore.getItemAsync(KEY);
}

export async function setRefreshToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(KEY, token);
    return;
  }
  await SecureStore.setItemAsync(KEY, token);
}

export async function clearRefreshToken(): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(KEY);
    return;
  }
  await SecureStore.deleteItemAsync(KEY);
}
