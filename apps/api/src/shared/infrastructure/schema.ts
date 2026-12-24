import {
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const userRole = pgEnum('user_role', ['admin', 'supervisor', 'guard']);
export const userStatus = pgEnum('user_status', ['invited', 'active', 'deactivated']);
export const userTokenPurpose = pgEnum('user_token_purpose', ['invite', 'password_reset']);

export const companies = pgTable('companies', {
  id: uuid().primaryKey(),
  cnpj: text().notNull().unique('companies_cnpj_key'),
  name: text().notNull(),
  createdAt: instant('created_at').notNull(),
});

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id),
    name: text().notNull(),
    email: text().notNull().unique('users_email_key'),
    role: userRole().notNull(),
    status: userStatus().notNull(),
    passwordHash: text('password_hash'),
    createdAt: instant('created_at').notNull(),
  },
  // Também atende a listagem por empresa e serve de alvo para as chaves compostas abaixo.
  (t) => [unique('users_company_id_id_key').on(t.companyId, t.id)],
);

export const userTokens = pgTable(
  'user_tokens',
  {
    id: uuid().primaryKey(),
    companyId: uuid('company_id').notNull(),
    userId: uuid('user_id').notNull(),
    purpose: userTokenPurpose().notNull(),
    tokenHash: text('token_hash').notNull().unique('user_tokens_token_hash_key'),
    expiresAt: instant('expires_at').notNull(),
    usedAt: instant('used_at'),
  },
  (t) => [
    // A chave composta impede que um registro aponte para usuário de outra empresa.
    foreignKey({
      name: 'user_tokens_user_fk',
      columns: [t.companyId, t.userId],
      foreignColumns: [users.companyId, users.id],
    }),
    index('user_tokens_user_idx').on(t.companyId, t.userId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey(),
    familyId: uuid('family_id').notNull(),
    companyId: uuid('company_id').notNull(),
    userId: uuid('user_id').notNull(),
    tokenHash: text('token_hash').notNull().unique('sessions_token_hash_key'),
    expiresAt: instant('expires_at').notNull(),
    usedAt: instant('used_at'),
    revokedAt: instant('revoked_at'),
  },
  (t) => [
    foreignKey({
      name: 'sessions_user_fk',
      columns: [t.companyId, t.userId],
      foreignColumns: [users.companyId, users.id],
    }),
    index('sessions_user_idx').on(t.companyId, t.userId),
    index('sessions_family_idx').on(t.familyId),
  ],
);

export const auditEntries = pgTable(
  'audit_entries',
  {
    id: uuid().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id),
    action: text().notNull(),
    actorId: uuid('actor_id'),
    targetId: uuid('target_id').notNull(),
    at: instant('at').notNull(),
  },
  (t) => [index('audit_entries_company_at_idx').on(t.companyId, t.at)],
);
