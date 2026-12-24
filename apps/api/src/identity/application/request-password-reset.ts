import type { LinkIssuer } from './link-issuer.js';
import type { TenantLocator, TenantStore } from './ports.js';

export class RequestPasswordReset {
  constructor(
    private readonly store: TenantStore,
    private readonly locator: TenantLocator,
    private readonly links: LinkIssuer,
  ) {}

  /** Termina igual exista o e-mail ou não. */
  async execute(input: { email: string }): Promise<void> {
    const email = input.email.trim().toLowerCase();
    const companyId = await this.locator.byEmail(email);
    if (!companyId) return;

    const send = await this.store.run(companyId, async (repositories) => {
      const user = await repositories.users.findByEmail(email);
      if (!user || user.status === 'deactivated') return null;
      return this.links.issue(repositories, user);
    });
    send?.();
  }
}
