import { IsString, Length, Matches } from 'class-validator';

export class RequestCodeDto {
  @IsString()
  @Length(3, 32)
  phone!: string;
}

export class VerifyCodeDto {
  @IsString()
  @Length(3, 32)
  phone!: string;

  @Matches(/^\d{6}$/)
  code!: string;
}

export class RefreshTokenDto {
  @IsString()
  @Length(20, 200)
  refreshToken!: string;
}
