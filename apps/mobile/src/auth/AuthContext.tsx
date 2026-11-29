import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { clearRefreshToken, getRefreshToken, setRefreshToken } from './tokenStorage';

export interface User {
  id: string;
  phone: string;
  displayName: string | null;
  locale: string;
  timezone: string;
}

interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  user: User | null;
  requestCode(phone: string): Promise<{ phone: string; resendInSeconds: number }>;
  verifyCode(phone: string, code: string): Promise<User>;
  updateDisplayName(displayName: string): Promise<void>;
  signOut(): Promise<void>;
  /** Llamada autenticada; renueva la sesión una vez si el token de acceso ha caducado. */
  authedFetch<T>(path: string, options?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown }): Promise<T>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const accessToken = useRef<string | null>(null);
  // Si varias llamadas reciben 401 a la vez, comparten una sola renovación (los tokens se usan una vez).
  const refreshing = useRef<Promise<string | null> | null>(null);

  const saveTokens = useCallback(async (tokens: Tokens) => {
    accessToken.current = tokens.accessToken;
    await setRefreshToken(tokens.refreshToken);
  }, []);

  const resetSession = useCallback(async () => {
    accessToken.current = null;
    await clearRefreshToken();
    setUser(null);
    setStatus('signedOut');
  }, []);

  const refreshAccessToken = useCallback((): Promise<string | null> => {
    if (!refreshing.current) {
      refreshing.current = (async () => {
        const stored = await getRefreshToken();
        if (!stored) return null;
        try {
          const tokens = await apiFetch<Tokens>('/auth/refresh', { method: 'POST', body: { refreshToken: stored } });
          await saveTokens(tokens);
          return tokens.accessToken;
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) await resetSession();
          return null;
        }
      })().finally(() => {
        refreshing.current = null;
      });
    }
    return refreshing.current;
  }, [resetSession, saveTokens]);

  const authedFetch = useCallback(
    async <T,>(path: string, options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {}) => {
      try {
        return await apiFetch<T>(path, { ...options, token: accessToken.current });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        const token = await refreshAccessToken();
        if (!token) throw error;
        return apiFetch<T>(path, { ...options, token });
      }
    },
    [refreshAccessToken],
  );

  // Al abrir la app: recuperar la sesión guardada.
  useEffect(() => {
    void (async () => {
      const token = await refreshAccessToken();
      if (!token) {
        setStatus('signedOut');
        return;
      }
      try {
        setUser(await apiFetch<User>('/me', { token }));
        setStatus('signedIn');
      } catch {
        setStatus('signedOut');
      }
    })();
  }, [refreshAccessToken]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      authedFetch,
      requestCode: (phone) => apiFetch('/auth/code', { method: 'POST', body: { phone } }),
      verifyCode: async (phone, code) => {
        const result = await apiFetch<Tokens & { user: User }>('/auth/verify', {
          method: 'POST',
          body: { phone, code },
        });
        await saveTokens(result);
        setUser(result.user);
        setStatus('signedIn');
        return result.user;
      },
      updateDisplayName: async (displayName) => {
        setUser(await authedFetch<User>('/me', { method: 'PATCH', body: { displayName } }));
      },
      signOut: async () => {
        const stored = await getRefreshToken();
        if (stored) {
          await apiFetch('/auth/logout', { method: 'POST', body: { refreshToken: stored } }).catch(() => undefined);
        }
        await resetSession();
      },
    }),
    [status, user, authedFetch, saveTokens, resetSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return value;
}
