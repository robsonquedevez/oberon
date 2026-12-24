import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthGuard } from './identity/infrastructure/http/auth.guard.js';
import { ExecutionsModule } from './executions/infrastructure/executions.module.js';
import { IdentityModule } from './identity/infrastructure/identity.module.js';
import { RoundsModule } from './rounds/infrastructure/rounds.module.js';
import type { Config } from './shared/infrastructure/config.js';
import { DatabaseModule } from './shared/infrastructure/database.module.js';
import { ErrorFilter } from './shared/infrastructure/http/error-filter.js';
import { HealthController } from './shared/infrastructure/http/health.controller.js';
import { rateLimitModule } from './shared/infrastructure/http/rate-limit.js';

@Module({})
export class AppModule {
  static with(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.with(config.databaseUrl),
        rateLimitModule(config.rateLimits),
        IdentityModule.with(config),
        RoundsModule,
        ExecutionsModule,
      ],
      controllers: [HealthController],
      providers: [
        // A ordem importa: o limite de pedidos vem antes da autenticação.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
