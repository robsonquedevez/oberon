import { invalidCredentials } from './errors.js';
import type { PasswordHasher, TenantLocator, TenantStore } from './ports.js';
import type { SessionIssuer, SignedInSession } from './session-issuer.js';

export class SignIn {
  constructor(
    private readonly store: TenantStore,
    private readonly locator: TenantLocator,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
  ) {}

  async execute(input: { email: string; password: string }): Promise<SignedInSession> {
    const email = input.email.trim().toLowerCase();
    const companyId = await this.locator.byEmail(email);
    const user =
      companyId && (await this.store.run(companyId, ({ users }) => users.findByEmail(email)));

    // A senha é conferida fora da transação porque o cálculo é lento de propósito.
    const matches = await this.hasher.verify((user && user.passwordHash) || null, input.password);
    if (!user || !matches || !user.canSignIn) throw invalidCredentials();

    return this.store.run(user.companyId, async (repositories) => {
      const current = await repositories.users.findByIdForUpdate(user.id);
      if (!current?.canSignIn || current.passwordHash !== user.passwordHash) {
        throw invalidCredentials();
      }
      return this.sessions.issue(repositories, current);
    });
  }
}
