// Lógica de sesión sin dependencias nativas (se prueba en session.test.ts).
import { ApiError } from '../api/client';

export interface User {
  id: string;
  phone: string;
  displayName: string | null;
  locale: string;
  timezone: string;
}

/**
 * Resultado de intentar renovar la sesión:
 * - rejected: el servidor dice que la sesión no vale (401, o 400 si el token guardado está corrupto).
 * - unreachable: no hay conexión o el servidor falla (red, 5xx, 429...). La sesión se conserva.
 */
export type RefreshOutcome = 'rejected' | 'unreachable';

export function classifyRefreshError(error: unknown): RefreshOutcome {
  if (error instanceof ApiError && (error.status === 401 || error.status === 400)) return 'rejected';
  return 'unreachable';
}

export type RestoreResult =
  | { kind: 'signedIn'; user: User }
  | { kind: 'signedOut' }
  /** Sin conexión: se conserva la sesión (con el último usuario conocido, si lo hay) y se reintenta. */
  | { kind: 'offline'; cachedUser: User | null };

export interface RestoreDeps {
  hasStoredSession(): Promise<boolean>;
  /** Renueva y guarda los tokens. Lanza el error de la API si falla. */
  refresh(): Promise<void>;
  fetchMe(): Promise<User>;
  getCachedUser(): Promise<User | null>;
}

/** Decide el estado al abrir la app. Solo un rechazo del servidor lleva al login; la falta de red no. */
export async function restoreSession(deps: RestoreDeps): Promise<RestoreResult> {
  if (!(await deps.hasStoredSession())) return { kind: 'signedOut' };

  try {
    await deps.refresh();
  } catch (error) {
    if (classifyRefreshError(error) === 'rejected') return { kind: 'signedOut' };
    return { kind: 'offline', cachedUser: await deps.getCachedUser() };
  }

  try {
    return { kind: 'signedIn', user: await deps.fetchMe() };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: 'signedOut' };
    return { kind: 'offline', cachedUser: await deps.getCachedUser() };
  }
}

/** Espera antes del reintento número `attempt` (0, 1, 2...): 2 s, 4 s, 8 s... hasta un máximo de 60 s. */
export function retryDelayMs(attempt: number): number {
  return Math.min(2000 * 2 ** attempt, 60_000);
}
