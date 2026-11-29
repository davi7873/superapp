import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface UserRow {
  id: string;
  phone: string;
  display_name: string | null;
  locale: string;
  timezone: string;
}

export interface PublicUser {
  id: string;
  phone: string;
  displayName: string | null;
  locale: string;
  timezone: string;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    phone: row.phone,
    displayName: row.display_name,
    locale: row.locale,
    timezone: row.timezone,
  };
}

@Injectable()
export class UsersRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: string): Promise<UserRow | null> {
    const { rows } = await this.db.query<UserRow>(
      'SELECT id, phone, display_name, locale, timezone FROM users WHERE id = $1',
      [id],
    );
    return rows[0] ?? null;
  }

  async updateDisplayName(id: string, displayName: string): Promise<UserRow | null> {
    const { rows } = await this.db.query<UserRow>(
      'UPDATE users SET display_name = $2 WHERE id = $1 RETURNING id, phone, display_name, locale, timezone',
      [id, displayName],
    );
    return rows[0] ?? null;
  }
}
