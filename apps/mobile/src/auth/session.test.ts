import { ApiError } from '../api/client';
import { classifyRefreshError, RestoreDeps, restoreSession, retryDelayMs, User } from './session';

const USER: User = { id: 'u1', phone: '+34612345678', displayName: 'Ana', locale: 'es', timezone: 'Europe/Madrid' };

function deps(overrides: Partial<RestoreDeps> = {}): RestoreDeps {
  return {
    hasStoredSession: jest.fn().mockResolvedValue(true),
    refresh: jest.fn().mockResolvedValue(undefined),
    fetchMe: jest.fn().mockResolvedValue(USER),
    getCachedUser: jest.fn().mockResolvedValue(USER),
    ...overrides,
  };
}

describe('restoreSession', () => {
  it('sin sesión guardada muestra el login', async () => {
    expect(await restoreSession(deps({ hasStoredSession: async () => false }))).toEqual({ kind: 'signedOut' });
  });

  it('con conexión y sesión válida entra', async () => {
    expect(await restoreSession(deps())).toEqual({ kind: 'signedIn', user: USER });
  });

  it('si el servidor rechaza la sesión muestra el login', async () => {
    const result = await restoreSession(deps({ refresh: jest.fn().mockRejectedValue(new ApiError(401, 'auth.session_expired')) }));
    expect(result).toEqual({ kind: 'signedOut' });
  });

  // Corrección R3: arrancar sin internet no cierra la sesión.
  it('sin internet conserva la sesión con el usuario guardado', async () => {
    const result = await restoreSession(deps({ refresh: jest.fn().mockRejectedValue(new ApiError(0, 'network')) }));
    expect(result).toEqual({ kind: 'offline', cachedUser: USER });
  });

  it('si el servidor está caído (5xx) también conserva la sesión', async () => {
    const result = await restoreSession(deps({ refresh: jest.fn().mockRejectedValue(new ApiError(503, 'generic')) }));
    expect(result).toEqual({ kind: 'offline', cachedUser: USER });
  });

  it('sin internet y sin usuario guardado sigue sin mostrar el login', async () => {
    const result = await restoreSession(
      deps({ refresh: jest.fn().mockRejectedValue(new ApiError(0, 'network')), getCachedUser: async () => null }),
    );
    expect(result).toEqual({ kind: 'offline', cachedUser: null });
  });

  it('si la red cae justo después de renovar, conserva la sesión', async () => {
    const result = await restoreSession(deps({ fetchMe: jest.fn().mockRejectedValue(new ApiError(0, 'network')) }));
    expect(result).toEqual({ kind: 'offline', cachedUser: USER });
  });
});

describe('classifyRefreshError', () => {
  it.each([
    [new ApiError(401, 'auth.session_expired'), 'rejected'],
    [new ApiError(400, 'generic'), 'rejected'],
    [new ApiError(0, 'network'), 'unreachable'],
    [new ApiError(500, 'generic'), 'unreachable'],
    [new ApiError(429, 'generic'), 'unreachable'],
    [new Error('otro'), 'unreachable'],
  ])('%p → %s', (error, expected) => {
    expect(classifyRefreshError(error)).toBe(expected);
  });
});

describe('retryDelayMs', () => {
  it('crece de forma exponencial hasta 60 s', () => {
    expect([0, 1, 2, 3, 4, 5, 10].map(retryDelayMs)).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  });
});
