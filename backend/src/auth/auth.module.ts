import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_CONFIG, AppConfig } from '../config/config';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ConsoleSmsSender, SMS_SENDER } from './sms';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.jwtSecret,
        signOptions: { expiresIn: config.jwtAccessTtlSeconds },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthRepository,
    JwtAuthGuard,
    // Proveedor de SMS real pendiente de decidir (docs/DECISIONS.md). loadConfig solo admite 'console' de momento.
    { provide: SMS_SENDER, useFactory: () => new ConsoleSmsSender() },
  ],
  exports: [JwtModule, JwtAuthGuard],
})
export class AuthModule {}
