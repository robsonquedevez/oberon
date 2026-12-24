import { Controller, Get, Inject } from '@nestjs/common';
import { Public } from '../../../identity/infrastructure/http/auth.guard.js';
import { Database } from '../database.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(Database) private readonly database: Database) {}

  @Public()
  @Get()
  async check() {
    await this.database.ping();
    return { status: 'ok' };
  }
}
