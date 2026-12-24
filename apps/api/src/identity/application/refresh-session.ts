import type { IdentityAuditor } from './ports.js';
import { sessionExpired } from './errors.js';
import type { Clock, SecretTokens, TenantLocator, TenantStore } from './ports.js';
import type { SessionIssuer, SignedInSession } from './session-issuer.js';

export class RefreshSession {
  constructor(
    private readonly store: TenantStore,
    private readonly locator: TenantLocator,
    private readonly secrets: SecretTokens,
    private readonly sessions: SessionIssuer,
    private readonly auditor: IdentityAuditor,
    private readonly clock: Clock,
  ) {}

  async execute(input: { refreshToken: string }): Promise<SignedInSession> {
    const tokenHash = this.secrets.hash(input.refreshToken);
    const companyId = await this.locator.bySession(tokenHash);
    if (!companyId) throw sessionExpired();

    // Lançar o erro dentro da transação desfaria a revogação, por isso ele sai só no final.
    const renewed = await this.store.run(companyId, async (repositories) => {
      const now = this.clock.now();
      const session = await repositories.sessions.consume(tokenHash, now);

      if (!session) {
        const reused = await repositories.sessions.findUsed(tokenHash);
        if (reused) {
          await repositories.sessions.revokeFamily(reused.familyId, now);
          await this.auditor.record(repositories, 'session.reuse_detected', {
            actorId: null,
            targetId: reused.userId,
          });
        }
        return null;
      }

      const user = await repositories.users.findByIdForUpdate(session.userId);
      return user?.canSignIn ? this.sessions.issue(repositories, user, session) : null;
    });

    if (!renewed) throw sessionExpired();
    return renewed;
  }
}
