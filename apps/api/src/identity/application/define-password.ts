import { Password } from '../domain/password.js';
import type { IdentityAuditor } from './ports.js';
import { invalidLink } from './errors.js';
import type { Clock, PasswordHasher, SecretTokens, TenantLocator, TenantStore } from './ports.js';

/** Conclui um convite ou uma recuperação de senha a partir do link recebido por e-mail. */
export class DefinePassword {
  constructor(
    private readonly store: TenantStore,
    private readonly locator: TenantLocator,
    private readonly secrets: SecretTokens,
    private readonly hasher: PasswordHasher,
    private readonly auditor: IdentityAuditor,
    private readonly clock: Clock,
  ) {}

  async execute(input: { token: string; password: string }): Promise<void> {
    const tokenHash = this.secrets.hash(input.token);
    const companyId = await this.locator.byUserToken(tokenHash);
    if (!companyId) throw invalidLink();

    await this.store.run(companyId, async (repositories) => {
      const now = this.clock.now();
      const token = await repositories.userTokens.consume(tokenHash, now);
      const user = token && (await repositories.users.findByIdForUpdate(token.userId));
      if (!user) throw invalidLink();

      const password = Password.create(input.password, user);
      await repositories.users.update(user.withPassword(await this.hasher.hash(password.value)));
      await repositories.sessions.revokeAllFor(user.id, now);
      await this.auditor.record(repositories, 'user.password_defined', {
        actorId: user.id,
        targetId: user.id,
      });
    });
  }
}
