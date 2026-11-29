// Corrección R3 (docs/REVISION-LOGIN.md): si la app arranca sin internet no muestra el login,
// conserva la sesión y reintenta. Se prueba el AuthProvider real con la red simulada.
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { AuthProvider, useAuth } from './AuthContext';

const mockStore = new Map<string, string>();
jest.mock('./tokenStorage', () => ({
  getRefreshToken: async () => mockStore.get('rt') ?? null,
  setRefreshToken: async (token: string) => {
    mockStore.set('rt', token);
  },
  clearRefreshToken: async () => {
    mockStore.delete('rt');
  },
  getCachedUserJson: async () => mockStore.get('user') ?? null,
  setCachedUserJson: async (json: string) => {
    mockStore.set('user', json);
  },
  clearCachedUser: async () => {
    mockStore.delete('user');
  },
}));

const ANA = { id: 'u1', phone: '+34612345678', displayName: 'Ana', locale: 'es', timezone: 'Europe/Madrid' };

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}
const networkDown = () => Promise.reject(new TypeError('Network request failed'));

/** Servidor simulado que funciona: renueva la sesión y devuelve el perfil. */
function serverUp(url: string) {
  if (url.endsWith('/auth/refresh')) {
    return Promise.resolve(jsonResponse(200, { accessToken: 'acc-2', refreshToken: 'rt-2', expiresInSeconds: 900 }));
  }
  if (url.endsWith('/me')) return Promise.resolve(jsonResponse(200, ANA));
  return Promise.resolve(jsonResponse(404, {}));
}

function Probe() {
  const { status, user, offline } = useAuth();
  return <Text testID="probe">{`${status}|${user?.displayName ?? '-'}|${offline ? 'offline' : 'online'}`}</Text>;
}

const probe = () => screen.getByTestId('probe').props.children as string;
const fetchMock = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AuthProvider al arrancar', () => {
  it('sin internet conserva la sesión con el usuario guardado, sin mostrar el login', async () => {
    mockStore.set('rt', 'rt-1');
    mockStore.set('user', JSON.stringify(ANA));
    fetchMock.mockImplementation(networkDown);

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(probe()).toBe('signedIn|Ana|offline'));
    expect(mockStore.get('rt')).toBe('rt-1'); // la sesión no se borra
  });

  it('cuando vuelve la conexión, reintenta solo y renueva la sesión', async () => {
    mockStore.set('rt', 'rt-1');
    mockStore.set('user', JSON.stringify(ANA));
    fetchMock.mockImplementation(networkDown);

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() => expect(probe()).toBe('signedIn|Ana|offline'));

    fetchMock.mockImplementation(serverUp);
    await act(async () => {
      jest.advanceTimersByTime(2000); // primer reintento
    });

    await waitFor(() => expect(probe()).toBe('signedIn|Ana|online'));
    expect(mockStore.get('rt')).toBe('rt-2');
  });

  it('sin internet ni usuario guardado espera en la pantalla de carga, no en el login', async () => {
    mockStore.set('rt', 'rt-1');
    fetchMock.mockImplementation(networkDown);

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(probe()).toBe('loading|-|offline'));
    expect(mockStore.get('rt')).toBe('rt-1');
  });

  it('si el servidor rechaza la sesión, sí muestra el login y borra los datos guardados', async () => {
    mockStore.set('rt', 'rt-1');
    mockStore.set('user', JSON.stringify(ANA));
    fetchMock.mockResolvedValue(jsonResponse(401, { code: 'auth.session_expired' }));

    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(probe()).toBe('signedOut|-|online'));
    expect(mockStore.has('rt')).toBe(false);
    expect(mockStore.has('user')).toBe(false);
  });

  it('sin sesión guardada muestra el login sin llamar a la red', async () => {
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(probe()).toBe('signedOut|-|online'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
