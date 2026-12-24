import type { User } from '../domain/user.js';
import { unauthenticated } from './errors.js';
import type { AccessTokens, TenantStore } from './ports.js';

/** Resolve quem faz o pedido. Lê o banco para que desativação e troca de perfil valham na hora. */
export class Identify {
  constructor(
    private readonly store: TenantStore,
    private readonly accessTokens: AccessTokens,
  ) {}

  async execute(accessToken: string): Promise<User> {
    const subject = await this.accessTokens.verify(accessToken);
    const user =
      subject &&
      (await this.store.run(subject.companyId, ({ users }) => users.findById(subject.userId)));
    if (!user?.canSignIn) throw unauthenticated();
    return user;
  }
}
