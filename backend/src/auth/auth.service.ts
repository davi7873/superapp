import { HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { APP_CONFIG, AppConfig, REFRESH_GRACE_SECONDS } from '../config/config';
import { PublicUser, toPublicUser } from '../users/users.repository';
import { AuthRepository } from './auth.repository';
import { normalizePhone } from './phone';
import { SMS_SENDER, SmsSender } from './sms';
import {
  deriveRefreshToken,
  generateOtp,
  generateRefreshToken,
  hashOtp,
  hashToken,
  safeEqualHex,
} from './tokens';

export const CODE_TTL_SECONDS = 5 * 60;
export const RESEND_INTERVAL_SECONDS = 30;
export const MAX_CODES_PER_HOUR = 5;
export const MAX_ATTEMPTS_PER_CODE = 5;

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

/**
 * Los errores llevan un `code` estable (p. ej. auth.code_invalid). El cliente lo traduce;
 * el backend no devuelve textos de interfaz.
 */
function authError(code: string, status: HttpStatus): HttpException {
  return status === HttpStatus.UNAUTHORIZED
    ? new UnauthorizedException({ code })
    : new HttpException({ code }, status);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly jwt: JwtService,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async requestCode(rawPhone: string): Promise<{ phone: string; expiresInSeconds: number; resendInSeconds: number }> {
    const phone = this.parsePhone(rawPhone);
    const now = Date.now();

    const recent = await this.repo.recentCodes(phone, new Date(now - 60 * 60 * 1000));
    const tooSoon = recent.last !== null && now - recent.last.getTime() < RESEND_INTERVAL_SECONDS * 1000;
    if (recent.count >= MAX_CODES_PER_HOUR || tooSoon) {
      throw authError('auth.too_many_requests', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = generateOtp();
    await this.repo.createVerification(
      phone,
      hashOtp(this.config.otpPepper, phone, code),
      new Date(now + CODE_TTL_SECONDS * 1000),
    );
    await this.sms.sendCode(phone, code);

    return { phone, expiresInSeconds: CODE_TTL_SECONDS, resendInSeconds: RESEND_INTERVAL_SECONDS };
  }

  async verifyCode(
    rawPhone: string,
    code: string,
  ): Promise<SessionTokens & { user: PublicUser; isNewUser: boolean }> {
    const phone = this.parsePhone(rawPhone);

    const verification = await this.repo.findActiveVerification(phone);
    if (!verification) throw authError('auth.code_expired', HttpStatus.UNAUTHORIZED);

    if (!(await this.repo.claimAttempt(verification.id, MAX_ATTEMPTS_PER_CODE))) {
      throw authError('auth.too_many_attempts', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!safeEqualHex(hashOtp(this.config.otpPepper, phone, code), verification.code_hash)) {
      throw authError('auth.code_invalid', HttpStatus.UNAUTHORIZED);
    }
    if (!(await this.repo.consumeVerification(verification.id))) {
      throw authError('auth.code_expired', HttpStatus.UNAUTHORIZED);
    }

    const { user, created } = await this.repo.upsertUserByPhone(phone);
    const tokens = await this.issueTokens(user.id);
    return { ...tokens, user: toPublicUser(user), isNewUser: created };
  }

  /**
   * Rota la sesión. Repetir la misma petición durante REFRESH_GRACE_SECONDS devuelve exactamente los
   * mismos tokens, por si la respuesta anterior no llegó a la app (docs/REVISION-LOGIN.md, R2):
   * el token nuevo se deriva del anterior y el de acceso se firma con la hora de la rotación.
   */
  async refresh(refreshToken: string): Promise<SessionTokens> {
    const successor = deriveRefreshToken(this.config.refreshDerivationKey, refreshToken);
    const rotation = await this.repo.rotateRefreshToken(
      hashToken(refreshToken),
      hashToken(successor),
      this.config.refreshTtlDays,
      REFRESH_GRACE_SECONDS,
    );
    if (!rotation) throw authError('auth.session_expired', HttpStatus.UNAUTHORIZED);

    const accessToken = await this.jwt.signAsync({
      sub: rotation.userId,
      iat: Math.floor(rotation.rotatedAt.getTime() / 1000),
    });
    return { accessToken, refreshToken: successor, expiresInSeconds: this.config.jwtAccessTtlSeconds };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.repo.revokeForLogout(hashToken(refreshToken));
  }

  private parsePhone(rawPhone: string): string {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw authError('auth.invalid_phone', HttpStatus.BAD_REQUEST);
    return phone;
  }

  private async issueTokens(userId: string): Promise<SessionTokens> {
    const accessToken = await this.jwt.signAsync({ sub: userId });
    const refreshToken = generateRefreshToken();
    await this.repo.storeRefreshToken(
      userId,
      hashToken(refreshToken),
      new Date(Date.now() + this.config.refreshTtlDays * 24 * 60 * 60 * 1000),
    );
    return { accessToken, refreshToken, expiresInSeconds: this.config.jwtAccessTtlSeconds };
  }
}
