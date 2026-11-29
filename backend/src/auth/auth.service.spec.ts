import { HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { loadConfig } from '../config/config';
import { AuthRepository } from './auth.repository';
import { AuthService, MAX_CODES_PER_HOUR } from './auth.service';
import { SmsSender } from './sms';
import { hashOtp, hashToken } from './tokens';

const config = loadConfig({});
const PHONE = '+34612345678';

function setup() {
  const repo = {
    recentCodes: jest.fn().mockResolvedValue({ count: 0, last: null }),
    createVerification: jest.fn().mockResolvedValue(undefined),
    findActiveVerification: jest.fn(),
    claimAttempt: jest.fn().mockResolvedValue(true),
    consumeVerification: jest.fn().mockResolvedValue(true),
    upsertUserByPhone: jest.fn().mockResolvedValue({
      user: { id: 'u1', phone: PHONE, display_name: null, locale: 'es', timezone: 'Europe/Madrid' },
      created: true,
    }),
    storeRefreshToken: jest.fn().mockResolvedValue(undefined),
    revokeIfValid: jest.fn(),
  };
  const sent: { phone: string; code: string }[] = [];
  const sms: SmsSender = {
    sendCode: async (phone, code) => {
      sent.push({ phone, code });
    },
  };
  const jwt = new JwtService({ secret: config.jwtSecret, signOptions: { expiresIn: 900 } });
  const service = new AuthService(repo as unknown as AuthRepository, jwt, sms, config);
  return { repo, sent, jwt, service };
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpException) return (error.getResponse() as { code: string }).code;
    throw error;
  }
  throw new Error('Se esperaba un error');
}

describe('AuthService.requestCode', () => {
  it('normaliza el teléfono, guarda el hash y envía el código', async () => {
    const { repo, sent, service } = setup();
    const result = await service.requestCode('612 34 56 78');

    expect(result.phone).toBe(PHONE);
    expect(sent).toHaveLength(1);
    expect(sent[0].code).toMatch(/^\d{6}$/);
    const [phone, storedHash] = repo.createVerification.mock.calls[0];
    expect(phone).toBe(PHONE);
    expect(storedHash).toBe(hashOtp(config.otpPepper, PHONE, sent[0].code));
    expect(storedHash).not.toContain(sent[0].code);
  });

  it('rechaza teléfonos no válidos', async () => {
    const { service } = setup();
    expect(await errorCode(service.requestCode('hola'))).toBe('auth.invalid_phone');
  });

  it('limita el reenvío inmediato', async () => {
    const { repo, sent, service } = setup();
    repo.recentCodes.mockResolvedValue({ count: 1, last: new Date() });
    expect(await errorCode(service.requestCode(PHONE))).toBe('auth.too_many_requests');
    expect(sent).toHaveLength(0);
  });

  it('limita el número de códigos por hora', async () => {
    const { repo, service } = setup();
    repo.recentCodes.mockResolvedValue({ count: MAX_CODES_PER_HOUR, last: new Date(Date.now() - 10 * 60_000) });
    expect(await errorCode(service.requestCode(PHONE))).toBe('auth.too_many_requests');
  });
});

describe('AuthService.verifyCode', () => {
  const verification = (code: string) => ({
    id: 'v1',
    phone: PHONE,
    code_hash: hashOtp(config.otpPepper, PHONE, code),
    attempts: 0,
  });

  it('con el código correcto crea la sesión', async () => {
    const { repo, jwt, service } = setup();
    repo.findActiveVerification.mockResolvedValue(verification('123456'));

    const result = await service.verifyCode(PHONE, '123456');

    expect(result.isNewUser).toBe(true);
    expect(result.user).toEqual({ id: 'u1', phone: PHONE, displayName: null, locale: 'es', timezone: 'Europe/Madrid' });
    expect((await jwt.verifyAsync(result.accessToken)).sub).toBe('u1');
    expect(repo.consumeVerification).toHaveBeenCalledWith('v1');
    expect(repo.storeRefreshToken.mock.calls[0][1]).toBe(hashToken(result.refreshToken));
  });

  it('con un código incorrecto falla y no consume el código', async () => {
    const { repo, service } = setup();
    repo.findActiveVerification.mockResolvedValue(verification('123456'));
    expect(await errorCode(service.verifyCode(PHONE, '000000'))).toBe('auth.code_invalid');
    expect(repo.consumeVerification).not.toHaveBeenCalled();
  });

  it('sin código activo responde que ha caducado', async () => {
    const { repo, service } = setup();
    repo.findActiveVerification.mockResolvedValue(null);
    expect(await errorCode(service.verifyCode(PHONE, '123456'))).toBe('auth.code_expired');
  });

  it('bloquea tras agotar los intentos aunque el código sea correcto', async () => {
    const { repo, service } = setup();
    repo.findActiveVerification.mockResolvedValue(verification('123456'));
    repo.claimAttempt.mockResolvedValue(false);
    expect(await errorCode(service.verifyCode(PHONE, '123456'))).toBe('auth.too_many_attempts');
  });

  it('no permite usar dos veces el mismo código', async () => {
    const { repo, service } = setup();
    repo.findActiveVerification.mockResolvedValue(verification('123456'));
    repo.consumeVerification.mockResolvedValue(false);
    expect(await errorCode(service.verifyCode(PHONE, '123456'))).toBe('auth.code_expired');
  });
});

describe('AuthService.refresh', () => {
  it('rechaza tokens no válidos', async () => {
    const { repo, service } = setup();
    repo.revokeIfValid.mockResolvedValue(null);
    expect(await errorCode(service.refresh('x'.repeat(43)))).toBe('auth.session_expired');
  });

  it('emite tokens nuevos con uno válido', async () => {
    const { repo, service } = setup();
    repo.revokeIfValid.mockResolvedValue('u1');
    const tokens = await service.refresh('x'.repeat(43));
    expect(tokens.refreshToken).not.toBe('x'.repeat(43));
  });
});
