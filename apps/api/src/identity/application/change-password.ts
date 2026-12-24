import { Password } from '../domain/password.js';
import type { User } from '../domain/user.js';
import type { IdentityAuditor } from './ports.js';
import { unauthenticated, wrongPassword } from './errors.js';
import type { Clock, PasswordHasher, TenantStore } from './ports.js';
import type { SessionIssuer, SignedInSession } from './session-issuer.js';

export class ChangePassword {
  constructor(
    private readonly store: TenantStore,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
    private readonly auditor: IdentityAuditor,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: User,
    input: { currentPassword: string; newPassword: string },
  ): Promise<SignedInSession> {
    if (!(await this.hasher.verify(actor.passwordHash, input.currentPassword))) {
      throw wrongPassword();
    }
    const passwordHash = await this.hasher.hash(Password.create(input.newPassword, actor).value);

    return this.store.run(actor.companyId, async (repositories) => {
      const user = await repositories.users.findByIdForUpdate(actor.id);
      if (!user?.canSignIn || user.passwordHash !== actor.passwordHash) throw unauthenticated();

      const updated = user.withPassword(passwordHash);
      await repositories.users.update(updated);
      await repositories.sessions.revokeAllFor(user.id, this.clock.now());
      await this.auditor.record(repositories, 'user.password_changed', {
        actorId: user.id,
        targetId: user.id,
      });
      return this.sessions.issue(repositories, updated);
    });
  }
}
