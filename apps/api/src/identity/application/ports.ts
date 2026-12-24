import type { Cnpj } from '../domain/cnpj.js';
import type { Role, User } from '../domain/user.js';

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

/** Segredos enviados ao usuário. O banco guarda apenas o hash. */
export interface SecretTokens {
  generate(): { token: string; hash: string };
  hash(token: string): string;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /** Com hash nulo, gasta o mesmo tempo e devolve false, para não revelar quais e-mails existem. */
  verify(hash: string | null, plain: string): Promise<boolean>;
}

export interface TokenSubject {
  userId: string;
  companyId: string;
}

export interface AccessTokens {
  issue(subject: TokenSubject): Promise<{ token: string; expiresAt: Date }>;
  verify(token: string): Promise<TokenSubject | null>;
}

/** Entrega em segundo plano: uma falha de envio é registrada, mas não chega a quem chamou. */
export interface Notifier {
  invite(message: { to: string; name: string; companyName: string; token: string }): void;
  passwordReset(message: { to: string; name: string; token: string }): void;
}

/** Descobre a empresa antes de haver sessão. É a única leitura que atravessa empresas. */
export interface TenantLocator {
  byEmail(email: string): Promise<string | null>;
  byUserToken(tokenHash: string): Promise<string | null>;
  bySession(tokenHash: string): Promise<string | null>;
}

export interface Company {
  id: string;
  cnpj: Cnpj;
  name: string;
  createdAt: Date;
}

export type UserTokenPurpose = 'invite' | 'password_reset';

export interface UserToken {
  id: string;
  userId: string;
  purpose: UserTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
}

export interface Session {
  id: string;
  /** Todas as renovações de um mesmo login compartilham a família. */
  familyId: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export type AuditAction =
  | 'company.registered'
  | 'user.invited'
  | 'user.updated'
  | 'user.deactivated'
  | 'user.password_defined'
  | 'user.password_changed'
  | 'session.reuse_detected';

export interface AuditEntry {
  id: string;
  action: AuditAction;
  actorId: string | null;
  targetId: string;
  at: Date;
}

export interface CompanyRepository {
  /** Falha com COMPANY_ALREADY_REGISTERED se o CNPJ já existir. */
  add(company: Company): Promise<void>;
  name(): Promise<string>;
  /** Serializa mudanças que dependem do conjunto de administradores. */
  lock(): Promise<void>;
}

export interface UserRepository {
  /** Falha com EMAIL_ALREADY_IN_USE se o e-mail já existir em qualquer empresa. */
  add(user: User): Promise<void>;
  update(user: User): Promise<void>;
  findById(id: string): Promise<User | null>;
  findByIdForUpdate(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  list(page: { limit: number; after: string | null }): Promise<User[]>;
  countActive(role: Role): Promise<number>;
}

export interface UserTokenRepository {
  add(token: UserToken): Promise<void>;
  /** Marca como usado em uma única operação. Devolve null se for inválido, usado ou vencido. */
  consume(tokenHash: string, now: Date): Promise<UserToken | null>;
  invalidateAllFor(userId: string, now: Date): Promise<void>;
}

export interface SessionRepository {
  add(session: Session): Promise<void>;
  /** Marca como usada em uma única operação. */
  consume(tokenHash: string, now: Date): Promise<Session | null>;
  /** Encontra uma sessão já usada e não revogada: apresentá-la de novo indica possível roubo. */
  findUsed(tokenHash: string): Promise<Session | null>;
  revokeFamily(familyId: string, now: Date): Promise<void>;
  revokeAllFor(userId: string, now: Date): Promise<void>;
}

export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}

export interface TenantRepositories {
  companies: CompanyRepository;
  users: UserRepository;
  userTokens: UserTokenRepository;
  sessions: SessionRepository;
  audit: AuditLog;
}

/** Executa o trabalho em uma transação que só enxerga os dados da empresa informada. */
export interface TenantStore {
  run<T>(companyId: string, work: (repositories: TenantRepositories) => Promise<T>): Promise<T>;
}
