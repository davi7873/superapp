import { Body, Controller, Get, NotFoundException, Patch, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { CurrentUserId, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PublicUser, toPublicUser, UsersRepository } from './users.repository';

export class UpdateMeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 60)
  displayName!: string;
}

@UseGuards(JwtAuthGuard)
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersRepository) {}

  @Get()
  async me(@CurrentUserId() userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException({ code: 'user.not_found' });
    return toPublicUser(user);
  }

  @Patch()
  async update(@CurrentUserId() userId: string, @Body() dto: UpdateMeDto): Promise<PublicUser> {
    const user = await this.users.updateDisplayName(userId, dto.displayName);
    if (!user) throw new NotFoundException({ code: 'user.not_found' });
    return toPublicUser(user);
  }
}
