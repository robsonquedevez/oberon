import { Module } from '@nestjs/common';
import { Database } from '../../shared/infrastructure/database.js';
import { PostgresTenantStore } from '../../shared/infrastructure/postgres-tenant-store.js';
import { systemClock } from '../../shared/infrastructure/system.js';
import { createExecutions } from '../application/executions.js';
import { ExecutionsController } from './http/executions.controller.js';
import { executionRepositories } from './postgres-executions.js';
import { EXECUTIONS } from './tokens.js';
import { TrackRetention } from './track-retention.js';

@Module({
  controllers: [ExecutionsController],
  providers: [
    TrackRetention,
    {
      provide: EXECUTIONS,
      inject: [Database],
      useFactory: (database: Database) =>
        createExecutions({
          store: new PostgresTenantStore(database, executionRepositories),
          clock: systemClock,
        }),
    },
  ],
})
export class ExecutionsModule {}
