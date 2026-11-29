import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type AuthedRequest = Request & { userId?: string };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException({ code: 'auth.unauthenticated' });
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(header.slice('Bearer '.length));
      request.userId = payload.sub;
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'auth.unauthenticated' });
    }
  }
}

/** Id del usuario autenticado. Úsalo solo en rutas protegidas con JwtAuthGuard. */
export const CurrentUserId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const userId = context.switchToHttp().getRequest<AuthedRequest>().userId;
  if (!userId) throw new UnauthorizedException({ code: 'auth.unauthenticated' });
  return userId;
});
