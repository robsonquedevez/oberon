import type { IdentityAuditor } from './ports.js';
import { sessionExpired } from './errors.js';
import type {
  Clock,
  SecretTokens,
  Session,
  TenantLocator,
  TenantRepositories,
  TenantStore,
} from './ports.js';
import type { SessionIssuer, SignedInSession } from './session-issuer.js';

/**
 * A resposta de uma renovação pode se perder: a página recarrega ou o sinal do celular cai.
 * Por esse tempo, o cliente ainda pode tentar de novo com o token anterior.
 */
const RETRY_WINDOW = 60 * 1000;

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
      const session =
        (await repositories.sessions.consume(tokenHash, now)) ??
        (await this.retryOrRevoke(repositories, tokenHash, now));
      if (!session) return null;

      const user = await repositories.users.findByIdForUpdate(session.userId);
      return user?.canSignIn ? this.sessions.issue(repositories, user, session) : null;
    });

    if (!renewed) throw sessionExpired();
    return renewed;
  }

  /**
   * Um token já usado voltou. Se o seguinte nunca foi usado e faz pouco tempo, o cliente só não
   * recebeu a resposta. Senão, há duas pessoas com a mesma sessão, e ela termina para as duas.
   */
  private async retryOrRevoke(
    repositories: TenantRepositories,
    tokenHash: string,
    now: Date,
  ): Promise<Session | null> {
    const { sessions } = repositories;
    const used = await sessions.findUsed(tokenHash);
    if (!used || used.expiresAt <= now) return null;

    const isRecent = now.getTime() - used.usedAt.getTime() <= RETRY_WINDOW;
    if (isRecent && !(await sessions.wasUsedAfter(used.familyId, used.usedAt))) return used;

    await sessions.revokeFamily(used.familyId, now);
    await this.auditor.record(repositories, 'session.reuse_detected', {
      actorId: null,
      targetId: used.userId,
    });
    return null;
  }
}
