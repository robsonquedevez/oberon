import { Module } from '@nestjs/common';
import { Database } from '../../shared/infrastructure/database.js';
import { PostgresTenantStore } from '../../shared/infrastructure/postgres-tenant-store.js';
import { systemClock, uuidGenerator } from '../../shared/infrastructure/system.js';
import { createRounds } from '../application/rounds.js';
import { RoundsController } from './http/rounds.controller.js';
import { roundRepositories } from './postgres-rounds.js';
import { qrCodeGenerator } from './qr-code-generator.js';
import { ROUNDS } from './tokens.js';

@Module({
  controllers: [RoundsController],
  providers: [
    {
      provide: ROUNDS,
      inject: [Database],
      useFactory: (database: Database) =>
        createRounds({
          store: new PostgresTenantStore(database, roundRepositories),
          clock: systemClock,
          ids: uuidGenerator,
          codes: qrCodeGenerator,
        }),
    },
  ],
})
export class RoundsModule {}
