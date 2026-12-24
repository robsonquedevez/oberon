import type { AuditEntry } from '../../../shared/application/ports.js';
import { User } from '../../domain/user.js';
import { companyAlreadyRegistered, emailAlreadyInUse } from '../errors.js';
import type {
  AccessTokens,
  Clock,
  Company,
  IdGenerator,
  Notifier,
  PasswordHasher,
  SecretTokens,
  Session,
  TenantLocator,
  TenantRepositories,
  TenantStore,
  UserToken,
} from '../ports.js';

type Owned<T> = T & { companyId: string };
type Closed = { usedAt: Date | null; revokedAt: Date | null };

interface State {
  companies: Company[];
  users: User[];
  tokens: (Owned<UserToken> & { usedAt: Date | null })[];
  sessions: (Owned<Session> & Closed)[];
  audit: Owned<AuditEntry>[];
}

/** Imita o banco: isola por empresa e desfaz tudo se o trabalho falhar. */
export class InMemoryDatabase implements TenantStore, TenantLocator {
  state: State = { companies: [], users: [], tokens: [], sessions: [], audit: [] };

  async byEmail(email: string) {
    return this.state.users.find((u) => u.email === email)?.companyId ?? null;
  }
  async byUserToken(hash: string) {
    return this.state.tokens.find((t) => t.tokenHash === hash)?.companyId ?? null;
  }
  async bySession(hash: string) {
    return this.state.sessions.find((s) => s.tokenHash === hash)?.companyId ?? null;
  }

  async run<T>(companyId: string, work: (r: TenantRepositories) => Promise<T>): Promise<T> {
    const before = this.state;
    this.state = {
      companies: [...before.companies],
      users: [...before.users],
      tokens: before.tokens.map((t) => ({ ...t })),
      sessions: before.sessions.map((s) => ({ ...s })),
      audit: [...before.audit],
    };
    try {
      return await work(this.repositories(companyId));
    } catch (error) {
      this.state = before;
      throw error;
    }
  }

  private repositories(companyId: string): TenantRepositories {
    const s = this.state;
    const users = () => s.users.filter((u) => u.companyId === companyId);
    const tokens = () => s.tokens.filter((t) => t.companyId === companyId);
    const sessions = () => s.sessions.filter((x) => x.companyId === companyId);
    const findById = async (id: string) => users().find((u) => u.id === id) ?? null;

    return {
      companies: {
        add: async (company) => {
          if (s.companies.some((c) => c.cnpj.value === company.cnpj.value)) {
            throw companyAlreadyRegistered();
          }
          s.companies.push(company);
        },
        name: async () => s.companies.find((c) => c.id === companyId)!.name,
        lock: async () => {},
      },
      users: {
        add: async (user) => {
          if (s.users.some((u) => u.email === user.email)) throw emailAlreadyInUse();
          s.users.push(user);
        },
        update: async (user) => {
          s.users[s.users.findIndex((u) => u.id === user.id)] = user;
        },
        findById,
        findByIdForUpdate: findById,
        findByEmail: async (email) => users().find((u) => u.email === email) ?? null,
        list: async ({ limit, after }) =>
          users()
            .sort((a, b) => a.id.localeCompare(b.id))
            .filter((u) => after === null || u.id > after)
            .slice(0, limit),
        countActive: async (role) =>
          users().filter((u) => u.role === role && u.status === 'active').length,
      },
      userTokens: {
        add: async (token) => void s.tokens.push({ ...token, companyId, usedAt: null }),
        consume: async (hash, now) => {
          const token = tokens().find(
            (t) => t.tokenHash === hash && !t.usedAt && t.expiresAt > now,
          );
          if (!token) return null;
          token.usedAt = now;
          return token;
        },
        invalidateAllFor: async (userId, now) => {
          for (const t of tokens()) if (t.userId === userId) t.usedAt ??= now;
        },
      },
      sessions: {
        add: async (session) =>
          void s.sessions.push({ ...session, companyId, usedAt: null, revokedAt: null }),
        consume: async (hash, now) => {
          const session = sessions().find(
            (x) => x.tokenHash === hash && !x.usedAt && !x.revokedAt && x.expiresAt > now,
          );
          if (!session) return null;
          session.usedAt = now;
          return session;
        },
        findUsed: async (hash) => {
          const x = sessions().find((x) => x.tokenHash === hash && !x.revokedAt);
          return x?.usedAt ? { ...x, usedAt: x.usedAt } : null;
        },
        wasUsedAfter: async (familyId, instant) =>
          sessions().some((x) => x.familyId === familyId && x.usedAt && x.usedAt > instant),
        revokeFamily: async (familyId, now) => {
          for (const x of sessions()) if (x.familyId === familyId) x.revokedAt ??= now;
        },
        revokeAllFor: async (userId, now) => {
          for (const x of sessions()) if (x.userId === userId) x.revokedAt ??= now;
        },
      },
      audit: { record: async (entry) => void s.audit.push({ ...entry, companyId }) },
    };
  }
}

export class FakeClock implements Clock {
  constructor(private current = new Date('2026-12-24T12:00:00Z')) {}
  now() {
    return this.current;
  }
  advance(ms: number) {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;
  next() {
    return `id-${String(++this.n).padStart(4, '0')}`;
  }
}

export class FakeSecretTokens implements SecretTokens {
  private n = 0;
  generate() {
    const token = `segredo-${++this.n}`;
    return { token, hash: this.hash(token) };
  }
  hash(token: string) {
    return `sha(${token})`;
  }
}

export class FakeHasher implements PasswordHasher {
  verified: (string | null)[] = [];
  async hash(plain: string) {
    return `argon(${plain})`;
  }
  async verify(hash: string | null, plain: string) {
    this.verified.push(hash);
    return hash === `argon(${plain})`;
  }
}

export class FakeAccessTokens implements AccessTokens {
  constructor(private readonly clock: Clock) {}
  async issue(subject: { userId: string; companyId: string }) {
    return {
      token: JSON.stringify(subject),
      expiresAt: new Date(this.clock.now().getTime() + 600_000),
    };
  }
  async verify(token: string) {
    try {
      return JSON.parse(token) as { userId: string; companyId: string };
    } catch {
      return null;
    }
  }
}

export class RecordingNotifier implements Notifier {
  sent: { kind: 'invite' | 'passwordReset'; to: string; token: string }[] = [];
  invite(m: { to: string; token: string }) {
    this.sent.push({ kind: 'invite', to: m.to, token: m.token });
  }
  passwordReset(m: { to: string; token: string }) {
    this.sent.push({ kind: 'passwordReset', to: m.to, token: m.token });
  }
  lastTokenFor(email: string): string {
    const message = this.sent.findLast((m) => m.to === email);
    if (!message) throw new Error(`Nenhuma mensagem para ${email}`);
    return message.token;
  }
}
