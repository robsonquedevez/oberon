import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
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

export const roundStatus = pgEnum('round_status', ['active', 'cancelled']);

export const rounds = pgTable(
  'rounds',
  {
    id: uuid().primaryKey(),
    companyId: uuid('company_id').notNull(),
    guardId: uuid('guard_id').notNull(),
    title: text().notNull(),
    /** Lista ordenada, sempre lida e gravada junto com a ronda. */
    checkpoints: jsonb().$type<StoredCheckpoint[]>().notNull(),
    startsOn: date('starts_on').notNull(),
    /** Última data possível. Nas rondas únicas é a própria data de início. */
    endsOn: date('ends_on'),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    weekdays: smallint().array().notNull(),
    timeZone: text('time_zone').notNull(),
    status: roundStatus().notNull(),
    cancelledAt: instant('cancelled_at'),
    createdAt: instant('created_at').notNull(),
  },
  (t) => [
    foreignKey({
      name: 'rounds_guard_fk',
      columns: [t.companyId, t.guardId],
      foreignColumns: [users.companyId, users.id],
    }),
    unique('rounds_company_id_id_key').on(t.companyId, t.id),
    index('rounds_guard_ends_on_idx').on(t.companyId, t.guardId, t.endsOn),
  ],
);

interface StoredCheckpoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

/** Conteúdo atual do QR code de cada ponto. */
export const checkpointCodes = pgTable(
  'checkpoint_codes',
  {
    companyId: uuid('company_id').notNull(),
    roundId: uuid('round_id').notNull(),
    checkpointId: uuid('checkpoint_id').notNull(),
    code: text().notNull(),
    issuedAt: instant('issued_at').notNull(),
  },
  (t) => [
    primaryKey({ name: 'checkpoint_codes_pkey', columns: [t.companyId, t.checkpointId] }),
    unique('checkpoint_codes_code_key').on(t.code),
    index('checkpoint_codes_round_idx').on(t.companyId, t.roundId),
    foreignKey({
      name: 'checkpoint_codes_round_fk',
      columns: [t.companyId, t.roundId],
      foreignColumns: [rounds.companyId, rounds.id],
    }),
  ],
);

export const executions = pgTable(
  'executions',
  {
    id: uuid().primaryKey(),
    companyId: uuid('company_id').notNull(),
    roundId: uuid('round_id').notNull(),
    guardId: uuid('guard_id').notNull(),
    date: date().notNull(),
    roundTitle: text('round_title').notNull(),
    timeZone: text('time_zone').notNull(),
    plannedStart: instant('planned_start').notNull(),
    plannedEnd: instant('planned_end').notNull(),
    /** Cópia dos pontos da ronda no momento do início, com o horário de cada visita. */
    checkpoints: jsonb().$type<StoredVisit[]>().notNull(),
    startedAt: instant('started_at').notNull(),
    finishedAt: instant('finished_at'),
    receivedAt: instant('received_at').notNull(),
  },
  (t) => [
    unique('executions_company_id_id_key').on(t.companyId, t.id),
    // Cada ocorrência é executada uma vez só. Também atende o relatório por período.
    unique('executions_round_date_key').on(t.companyId, t.roundId, t.date),
    index('executions_company_date_idx').on(t.companyId, t.date),
    foreignKey({
      name: 'executions_round_fk',
      columns: [t.companyId, t.roundId],
      foreignColumns: [rounds.companyId, rounds.id],
    }),
    foreignKey({
      name: 'executions_guard_fk',
      columns: [t.companyId, t.guardId],
      foreignColumns: [users.companyId, users.id],
    }),
  ],
);

interface StoredVisit extends StoredCheckpoint {
  visitedAt: string | null;
  visitMethod?: 'gps' | 'manual' | null;
}

export const trackPoints = pgTable(
  'track_points',
  {
    companyId: uuid('company_id').notNull(),
    executionId: uuid('execution_id').notNull(),
    recordedAt: instant('recorded_at').notNull(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    accuracyMeters: doublePrecision('accuracy_meters').notNull(),
    mocked: boolean().notNull(),
  },
  (t) => [
    primaryKey({ name: 'track_points_pkey', columns: [t.executionId, t.recordedAt] }),
    // Os pontos chegam quase em ordem, então um índice BRIN, minúsculo, basta para achar os vencidos.
    index('track_points_recorded_at_idx').using('brin', t.recordedAt),
    foreignKey({
      name: 'track_points_execution_fk',
      columns: [t.companyId, t.executionId],
      foreignColumns: [executions.companyId, executions.id],
    }),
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
