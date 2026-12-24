import type { Clock, SecretTokens, TenantLocator, TenantStore } from './ports.js';

export class SignOut {
  constructor(
    private readonly store: TenantStore,
    private readonly locator: TenantLocator,
    private readonly secrets: SecretTokens,
    private readonly clock: Clock,
  ) {}

  async execute(input: { refreshToken: string }): Promise<void> {
    const tokenHash = this.secrets.hash(input.refreshToken);
    const companyId = await this.locator.bySession(tokenHash);
    if (!companyId) return;

    await this.store.run(companyId, async ({ sessions }) => {
      const now = this.clock.now();
      const session =
        (await sessions.consume(tokenHash, now)) ?? (await sessions.findUsed(tokenHash));
      if (session) await sessions.revokeFamily(session.familyId, now);
    });
  }
}
