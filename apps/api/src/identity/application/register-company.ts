import { DomainError } from '../../shared/domain/domain-error.js';
import { Cnpj } from '../domain/cnpj.js';
import { Email } from '../domain/email.js';
import { User } from '../domain/user.js';
import type { IdentityAuditor } from './ports.js';
import type { LinkIssuer } from './link-issuer.js';
import type { Clock, IdGenerator, TenantStore } from './ports.js';

export class RegisterCompany {
  constructor(
    private readonly store: TenantStore,
    private readonly links: LinkIssuer,
    private readonly auditor: IdentityAuditor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    cnpj: string;
    companyName: string;
    adminName: string;
    adminEmail: string;
  }): Promise<void> {
    const now = this.clock.now();
    const companyId = this.ids.next();
    const cnpj = Cnpj.parse(input.cnpj);
    const name = input.companyName.trim();
    if (name.length === 0 || name.length > 200) {
      throw new DomainError('invalid', 'INVALID_NAME', 'Informe a razão social da empresa.');
    }
    const admin = User.invite({
      id: this.ids.next(),
      companyId,
      name: input.adminName,
      email: Email.parse(input.adminEmail),
      role: 'admin',
      now,
    });

    const send = await this.store.run(companyId, async (repositories) => {
      await repositories.companies.add({ id: companyId, cnpj, name, createdAt: now });
      await repositories.users.add(admin);
      await this.auditor.record(repositories, 'company.registered', {
        actorId: null,
        targetId: companyId,
      });
      return this.links.issue(repositories, admin);
    });
    send();
  }
}
