import { type DynamicModule, Module } from '@nestjs/common';
import { systemClock, uuidGenerator } from '../../shared/infrastructure/system.js';
import type { Config } from '../../shared/infrastructure/config.js';
import { Database } from '../../shared/infrastructure/database.js';
import { PostgresTenantStore } from '../../shared/infrastructure/postgres-tenant-store.js';
import { createIdentity } from '../application/identity.js';
import type { Notifier } from '../application/ports.js';
import { EmailNotifier } from './email-notifier.js';
import { OnboardingController } from './http/onboarding.controller.js';
import { SessionsController } from './http/sessions.controller.js';
import { UsersController } from './http/users.controller.js';
import { identityRepositories, PostgresTenantLocator } from './postgres-store.js';
import { Argon2PasswordHasher, JwtAccessTokens, RandomSecretTokens } from './security.js';
import { IDENTITY, NOTIFIER } from './tokens.js';

export { IDENTITY, NOTIFIER };

@Module({})
export class IdentityModule {
  static with(config: Config): DynamicModule {
    return {
      module: IdentityModule,
      controllers: [OnboardingController, SessionsController, UsersController],
      providers: [
        {
          provide: NOTIFIER,
          useFactory: () =>
            EmailNotifier.overSmtp(config.smtpUrl, config.mailFrom, config.webOrigin),
        },
        {
          provide: IDENTITY,
          inject: [Database, NOTIFIER],
          useFactory: (database: Database, notifier: Notifier) =>
            createIdentity({
              store: new PostgresTenantStore(database, identityRepositories),
              locator: new PostgresTenantLocator(database),
              clock: systemClock,
              ids: uuidGenerator,
              secrets: new RandomSecretTokens(),
              hasher: new Argon2PasswordHasher(),
              accessTokens: new JwtAccessTokens(config.jwtSecret, systemClock),
              notifier,
            }),
        },
      ],
      exports: [IDENTITY],
    };
  }
}
