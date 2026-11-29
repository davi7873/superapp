// Corrección: en la web el usuario no se guarda en localStorage; en el móvil, en el almacenamiento seguro.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { clearCachedUser, getCachedUserJson, setCachedUserJson } from './tokenStorage';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

const USER_JSON = JSON.stringify({ id: 'u1', phone: '+34612345678', displayName: 'Ana' });

class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

describe('caché del usuario en la web', () => {
  let localStorage: MemoryStorage;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    localStorage = new MemoryStorage();
    (globalThis as { localStorage?: unknown }).localStorage = localStorage;
  });

  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('no guarda el usuario en localStorage', async () => {
    await setCachedUserJson(USER_JSON);
    expect(localStorage.length).toBe(0);
    expect(await getCachedUserJson()).toBeNull();
  });

  it('borra el usuario que hubiera guardado una versión anterior', async () => {
    localStorage.setItem('superapp.user', USER_JSON);
    await setCachedUserJson(USER_JSON);
    expect(localStorage.getItem('superapp.user')).toBeNull();

    localStorage.setItem('superapp.user', USER_JSON);
    await clearCachedUser();
    expect(localStorage.getItem('superapp.user')).toBeNull();
  });

  it('nunca lee un usuario de localStorage', async () => {
    localStorage.setItem('superapp.user', USER_JSON);
    expect(await getCachedUserJson()).toBeNull();
  });
});

describe('caché del usuario en el móvil', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
  });

  it('lo guarda en el almacenamiento seguro y lo recupera', async () => {
    await setCachedUserJson(USER_JSON);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('superapp.user', USER_JSON);
    expect(await getCachedUserJson()).toBe(USER_JSON);
    await clearCachedUser();
    expect(await getCachedUserJson()).toBeNull();
  });
});
