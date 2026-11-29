import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ApiError, apiFetch } from '../api/client';
import { classifyRefreshError, restoreSession, retryDelayMs, User } from './session';
import {
  clearCachedUser,
  clearRefreshToken,
  getCachedUserJson,
  getRefreshToken,
  setCachedUserJson,
  setRefreshToken,
} from './tokenStorage';

export type { User } from './session';

interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

type Status = 'loading' | 'signedOut' | 'signedIn';
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface AuthValue {
  status: Status;
  user: User | null;
  /** No se puede contactar con el servidor. La sesión se conserva y se reintenta sola. */
  offline: boolean;
  requestCode(phone: string): Promise<{ phone: string; resendInSeconds: number }>;
  verifyCode(phone: string, code: string): Promise<User>;
  updateDisplayName(displayName: string): Promise<void>;
  signOut(): Promise<void>;
  /** Llamada autenticada; renueva la sesión una vez si el token de acceso ha caducado. */
  authedFetch<T>(path: string, options?: { method?: Method; body?: unknown }): Promise<T>;
}

const AuthContext = createContext<AuthValue | null>(null);

function parseUser(json: string | null): User | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as User;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [offline, setOffline] = useState(false);
  const accessToken = useRef<string | null>(null);
  // Si varias llamadas necesitan renovar a la vez, comparten una sola renovación.
  const refreshing = useRef<Promise<string> | null>(null);
  const retryAttempt = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoring = useRef(false);
  const restoreRef = useRef<() => Promise<void>>(async () => undefined);

  const rememberUser = useCallback(async (next: User) => {
    setUser(next);
    await setCachedUserJson(JSON.stringify(next)).catch(() => undefined);
  }, []);

  const cancelRetry = useCallback(() => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;
  }, []);

  /** Reintenta con espera creciente (2 s, 4 s, 8 s... hasta 60 s). */
  const scheduleRetry = useCallback(() => {
    if (retryTimer.current) return;
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null;
      void restoreRef.current();
    }, retryDelayMs(retryAttempt.current++));
  }, []);

  const resetSession = useCallback(async () => {
    cancelRetry();
    accessToken.current = null;
    await clearRefreshToken();
    await clearCachedUser();
    setUser(null);
    setOffline(false);
    setStatus('signedOut');
  }, [cancelRetry]);

  const markOnline = useCallback(() => {
    cancelRetry();
    retryAttempt.current = 0;
    setOffline(false);
  }, [cancelRetry]);

  /**
   * Renueva los tokens y los guarda. Lanza el error si falla. Solo cierra la sesión si el servidor la
   * rechaza; sin conexión la conserva (el servidor acepta repetir la misma renovación durante 30 s).
   */
  const refreshTokens = useCallback((): Promise<string> => {
    if (!refreshing.current) {
      refreshing.current = (async () => {
        const stored = await getRefreshToken();
        if (!stored) throw new ApiError(401, 'auth.session_expired');
        try {
          const tokens = await apiFetch<Tokens>('/auth/refresh', { method: 'POST', body: { refreshToken: stored } });
          accessToken.current = tokens.accessToken;
          await setRefreshToken(tokens.refreshToken);
          return tokens.accessToken;
        } catch (error) {
          if (classifyRefreshError(error) === 'rejected') await resetSession();
          throw error;
        }
      })().finally(() => {
        refreshing.current = null;
      });
    }
    return refreshing.current;
  }, [resetSession]);

  /** Recupera la sesión guardada. Sin conexión no muestra el login: conserva la sesión y reintenta. */
  const restore = useCallback(async () => {
    if (restoring.current) return;
    restoring.current = true;
    cancelRetry();
    try {
      const result = await restoreSession({
        hasStoredSession: async () => (await getRefreshToken()) !== null,
        refresh: async () => {
          await refreshTokens();
        },
        fetchMe: () => apiFetch<User>('/me', { token: accessToken.current }),
        getCachedUser: async () => parseUser(await getCachedUserJson()),
      });
      if (result.kind === 'signedIn') {
        markOnline();
        await rememberUser(result.user);
        setStatus('signedIn');
      } else if (result.kind === 'signedOut') {
        await resetSession();
      } else {
        setOffline(true);
        // Con usuario guardado se entra en la app; sin él se queda en la pantalla de carga, nunca en el login.
        if (result.cachedUser) {
          setUser(result.cachedUser);
          setStatus('signedIn');
        }
        scheduleRetry();
      }
    } finally {
      restoring.current = false;
    }
  }, [cancelRetry, markOnline, refreshTokens, rememberUser, resetSession, scheduleRetry]);
  restoreRef.current = restore;

  useEffect(() => {
    void restore();
    // Al volver a primer plano sin conexión, reintenta enseguida en lugar de esperar al temporizador.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && retryTimer.current) void restoreRef.current();
    });
    return () => {
      subscription.remove();
      cancelRetry();
    };
    // Solo al montar: después restore se llama a través de restoreRef.
  }, []);

  const authedFetch = useCallback(
    async <T,>(path: string, options: { method?: Method; body?: unknown } = {}): Promise<T> => {
      try {
        const result = await apiFetch<T>(path, { ...options, token: accessToken.current });
        if (offline) markOnline();
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 0) {
          setOffline(true);
          scheduleRetry();
          throw error;
        }
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        const token = await refreshTokens();
        return apiFetch<T>(path, { ...options, token });
      }
    },
    [markOnline, offline, refreshTokens, scheduleRetry],
  );

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      offline,
      authedFetch,
      requestCode: (phone) => apiFetch('/auth/code', { method: 'POST', body: { phone } }),
      verifyCode: async (phone, code) => {
        const result = await apiFetch<Tokens & { user: User }>('/auth/verify', {
          method: 'POST',
          body: { phone, code },
        });
        accessToken.current = result.accessToken;
        await setRefreshToken(result.refreshToken);
        markOnline();
        await rememberUser(result.user);
        setStatus('signedIn');
        return result.user;
      },
      updateDisplayName: async (displayName) => {
        await rememberUser(await authedFetch<User>('/me', { method: 'PATCH', body: { displayName } }));
      },
      signOut: async () => {
        const stored = await getRefreshToken();
        if (stored) {
          await apiFetch('/auth/logout', { method: 'POST', body: { refreshToken: stored } }).catch(() => undefined);
        }
        await resetSession();
      },
    }),
    [status, user, offline, authedFetch, markOnline, rememberUser, resetSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return value;
}
