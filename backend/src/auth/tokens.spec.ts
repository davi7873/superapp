import { deriveRefreshToken } from './tokens';

describe('deriveRefreshToken', () => {
  it('es determinista para el mismo token y clave', () => {
    expect(deriveRefreshToken('clave', 'token-a')).toBe(deriveRefreshToken('clave', 'token-a'));
  });

  it('cambia con el token o con la clave', () => {
    const base = deriveRefreshToken('clave', 'token-a');
    expect(deriveRefreshToken('clave', 'token-b')).not.toBe(base);
    expect(deriveRefreshToken('otra-clave', 'token-a')).not.toBe(base);
  });

  it('tiene 256 bits en base64url', () => {
    expect(deriveRefreshToken('clave', 'token-a')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
