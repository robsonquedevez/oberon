import type { User } from '../domain/user.js';
import type {
  Clock,
  IdGenerator,
  Notifier,
  SecretTokens,
  TenantRepositories,
  UserTokenPurpose,
} from './ports.js';

const HOUR = 60 * 60 * 1000;
const LIFETIME: Record<UserTokenPurpose, number> = { invite: 72 * HOUR, password_reset: HOUR };

/** Cria o link que deixa o usuário definir a senha. Só o mais recente vale. */
export class LinkIssuer {
  constructor(
    private readonly secrets: SecretTokens,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly notifier: Notifier,
  ) {}

  /** Devolve a função de envio, que deve ser chamada só depois de a transação terminar. */
  async issue(repositories: TenantRepositories, user: User): Promise<() => void> {
    const now = this.clock.now();
    const purpose: UserTokenPurpose = user.status === 'invited' ? 'invite' : 'password_reset';
    const { token, hash } = this.secrets.generate();

    await repositories.userTokens.invalidateAllFor(user.id, now);
    await repositories.userTokens.add({
      id: this.ids.next(),
      userId: user.id,
      purpose,
      tokenHash: hash,
      expiresAt: new Date(now.getTime() + LIFETIME[purpose]),
    });

    const recipient = { to: user.email, name: user.name, token };
    if (purpose === 'password_reset') return () => this.notifier.passwordReset(recipient);
    const companyName = await repositories.companies.name();
    return () => this.notifier.invite({ ...recipient, companyName });
  }
}
