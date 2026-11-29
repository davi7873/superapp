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

// Último usuario conocido, para mostrar la app sin conexión (docs/REVISION-LOGIN.md, R3).
// Solo en el móvil, en el almacenamiento seguro del sistema. En la web NO se guarda: localStorage está al
// alcance de cualquier script inyectado. Sin conexión, la web espera en la pantalla de carga (nunca en el login).
const USER_KEY = 'superapp.user';

export async function getCachedUserJson(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  return SecureStore.getItemAsync(USER_KEY);
}

export async function setCachedUserJson(json: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(USER_KEY); // por si lo guardó una versión anterior
    return;
  }
  await SecureStore.setItemAsync(USER_KEY, json);
}

export async function clearCachedUser(): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(USER_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(USER_KEY);
}
