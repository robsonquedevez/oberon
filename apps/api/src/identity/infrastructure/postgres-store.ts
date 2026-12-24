import { and, asc, count, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../shared/infrastructure/database.js';
import { companies, sessions, users, userTokens } from '../../shared/infrastructure/schema.js';
import { auditLog } from '../../shared/infrastructure/postgres-tenant-store.js';
import { companyAlreadyRegistered, emailAlreadyInUse } from '../application/errors.js';
import type {
  CompanyRepository,
  SessionRepository,
  TenantLocator,
  TenantRepositories,
  UserRepository,
  UserTokenRepository,
} from '../application/ports.js';
import { User } from '../domain/user.js';

export function identityRepositories(tx: Transaction, companyId: string): TenantRepositories {
  return {
    companies: companyRepository(tx, companyId),
    users: userRepository(tx, companyId),
    userTokens: userTokenRepository(tx, companyId),
    sessions: sessionRepository(tx, companyId),
    audit: auditLog(tx, companyId),
  };
}

export class PostgresTenantLocator implements TenantLocator {
  constructor(private readonly database: Database) {}

  byEmail(email: string) {
    return this.locate(sql`company_id_by_email(${email})`);
  }
  byUserToken(tokenHash: string) {
    return this.locate(sql`company_id_by_user_token(${tokenHash})`);
  }
  bySession(tokenHash: string) {
    return this.locate(sql`company_id_by_session(${tokenHash})`);
  }

  private async locate(call: ReturnType<typeof sql>): Promise<string | null> {
    const { rows } = await this.database.client.execute<{ id: string | null }>(
      sql`SELECT ${call} AS id`,
    );
    return rows[0]?.id ?? null;
  }
}

function companyRepository(tx: Transaction, companyId: string): CompanyRepository {
  return {
    async add(company) {
      await tx
        .insert(companies)
        .values({ ...company, cnpj: company.cnpj.value })
        .catch(onUniqueViolation('companies_cnpj_key', companyAlreadyRegistered));
    },
    async name() {
      const [row] = await tx
        .select({ name: companies.name })
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!row) throw new Error('Empresa da transação não encontrada.');
      return row.name;
    },
    async lock() {
      await tx
        .select({ id: companies.id })
        .from(companies)
        .where(eq(companies.id, companyId))
        .for('update');
    },
  };
}

// As políticas do banco já limitam cada consulta à empresa. O filtro repetido aqui
// permite usar os índices e mantém uma segunda barreira.
function userRepository(tx: Transaction, companyId: string): UserRepository {
  const byId = (id: string) => and(eq(users.companyId, companyId), eq(users.id, id));
  const toUser = (row: typeof users.$inferSelect | undefined) => (row ? User.restore(row) : null);

  return {
    async add(user) {
      await tx
        .insert(users)
        .values(toRow(user))
        .catch(onUniqueViolation('users_email_key', emailAlreadyInUse));
    },
    async update(user) {
      const { name, role, status, passwordHash } = user;
      await tx.update(users).set({ name, role, status, passwordHash }).where(byId(user.id));
    },
    async findById(id) {
      return toUser((await tx.select().from(users).where(byId(id)))[0]);
    },
    async findByIdForUpdate(id) {
      return toUser((await tx.select().from(users).where(byId(id)).for('update'))[0]);
    },
    async findByEmail(email) {
      const [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.companyId, companyId), eq(users.email, email)));
      return toUser(row);
    },
    async list({ limit, after }) {
      const rows = await tx
        .select()
        .from(users)
        .where(and(eq(users.companyId, companyId), after ? gt(users.id, after) : undefined))
        .orderBy(asc(users.id))
        .limit(limit);
      return rows.map((row) => User.restore(row));
    },
    async countActive(role) {
      const [row] = await tx
        .select({ total: count() })
        .from(users)
        .where(
          and(eq(users.companyId, companyId), eq(users.role, role), eq(users.status, 'active')),
        );
      return row?.total ?? 0;
    },
  };
}

function toRow(user: User): typeof users.$inferInsert {
  const { id, companyId, name, email, role, status, passwordHash, createdAt } = user;
  return { id, companyId, name, email, role, status, passwordHash, createdAt };
}

function userTokenRepository(tx: Transaction, companyId: string): UserTokenRepository {
  return {
    async add(token) {
      await tx.insert(userTokens).values({ ...token, companyId });
    },
    async consume(tokenHash, now) {
      const [row] = await tx
        .update(userTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(userTokens.tokenHash, tokenHash),
            isNull(userTokens.usedAt),
            gt(userTokens.expiresAt, now),
          ),
        )
        .returning();
      return row ?? null;
    },
    async invalidateAllFor(userId, now) {
      await tx
        .update(userTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(userTokens.companyId, companyId),
            eq(userTokens.userId, userId),
            isNull(userTokens.usedAt),
          ),
        );
    },
  };
}

function sessionRepository(tx: Transaction, companyId: string): SessionRepository {
  return {
    async add(session) {
      await tx.insert(sessions).values({ ...session, companyId });
    },
    async consume(tokenHash, now) {
      const [row] = await tx
        .update(sessions)
        .set({ usedAt: now })
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            isNull(sessions.usedAt),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, now),
          ),
        )
        .returning();
      return row ?? null;
    },
    async findUsed(tokenHash) {
      const [row] = await tx
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            isNotNull(sessions.usedAt),
            isNull(sessions.revokedAt),
          ),
        );
      return row?.usedAt ? { ...row, usedAt: row.usedAt } : null;
    },
    async wasUsedAfter(familyId, instant) {
      const [row] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(and(eq(sessions.familyId, familyId), gt(sessions.usedAt, instant)))
        .limit(1);
      return row !== undefined;
    },
    async revokeFamily(familyId, now) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
    },
    async revokeAllFor(userId, now) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(sessions.companyId, companyId),
            eq(sessions.userId, userId),
            isNull(sessions.revokedAt),
          ),
        );
    },
  };
}

function onUniqueViolation(constraint: string, toError: () => Error) {
  return (error: unknown): never => {
    // O Drizzle embrulha o erro do driver em `cause`.
    const cause = (error as { cause?: { code?: string; constraint?: string } }).cause;
    if (cause?.code === '23505' && cause.constraint === constraint) throw toError();
    throw error;
  };
}
