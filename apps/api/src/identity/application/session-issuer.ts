import type { User } from '../domain/user.js';
import type {
  AccessTokens,
  Clock,
  IdGenerator,
  SecretTokens,
  TenantRepositories,
} from './ports.js';

const SESSION_LIFETIME = 30 * 24 * 60 * 60 * 1000;

export interface SignedInSession {
  user: User;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export class SessionIssuer {
  constructor(
    private readonly secrets: SecretTokens,
    private readonly accessTokens: AccessTokens,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Sem `previous`, começa uma sessão nova. Com ele, continua a mesma, sem adiar o vencimento. */
  async issue(
    repositories: TenantRepositories,
    user: User,
    previous?: { familyId: string; expiresAt: Date },
  ): Promise<SignedInSession> {
    const { token, hash } = this.secrets.generate();
    const expiresAt =
      previous?.expiresAt ?? new Date(this.clock.now().getTime() + SESSION_LIFETIME);

    await repositories.sessions.add({
      id: this.ids.next(),
      familyId: previous?.familyId ?? this.ids.next(),
      userId: user.id,
      tokenHash: hash,
      expiresAt,
    });

    const access = await this.accessTokens.issue({ userId: user.id, companyId: user.companyId });
    return {
      user,
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: token,
      refreshTokenExpiresAt: expiresAt,
    };
  }
}
