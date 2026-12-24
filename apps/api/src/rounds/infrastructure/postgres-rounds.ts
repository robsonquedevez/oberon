import { and, asc, eq, gt, gte, isNull, lte, or } from 'drizzle-orm';
import type { Transaction } from '../../shared/infrastructure/database.js';
import { auditLog } from '../../shared/infrastructure/postgres-tenant-store.js';
import { checkpointCodes, rounds, users } from '../../shared/infrastructure/schema.js';
import type {
  CheckpointCodeRepository,
  GuardDirectory,
  RoundRepositories,
  RoundRepository,
} from '../application/ports.js';
import { Round } from '../domain/round.js';
import { Schedule } from '../domain/schedule.js';

export function roundRepositories(tx: Transaction, companyId: string): RoundRepositories {
  return {
    rounds: roundRepository(tx, companyId),
    codes: checkpointCodeRepository(tx, companyId),
    guards: guardDirectory(tx, companyId),
    audit: auditLog(tx, companyId),
  };
}

export function checkpointCodeRepository(
  tx: Transaction,
  companyId: string,
): CheckpointCodeRepository {
  return {
    async save(roundId, { checkpointId, code, issuedAt }) {
      await tx
        .insert(checkpointCodes)
        .values({ companyId, roundId, checkpointId, code, issuedAt })
        .onConflictDoUpdate({
          target: [checkpointCodes.companyId, checkpointCodes.checkpointId],
          set: { code, issuedAt },
        });
    },
    ofRound(roundId) {
      return tx
        .select({
          checkpointId: checkpointCodes.checkpointId,
          code: checkpointCodes.code,
          issuedAt: checkpointCodes.issuedAt,
        })
        .from(checkpointCodes)
        .where(and(eq(checkpointCodes.companyId, companyId), eq(checkpointCodes.roundId, roundId)));
    },
    async findCheckpoint(code) {
      const [row] = await tx
        .select({ checkpointId: checkpointCodes.checkpointId })
        .from(checkpointCodes)
        .where(and(eq(checkpointCodes.companyId, companyId), eq(checkpointCodes.code, code)));
      return row?.checkpointId ?? null;
    },
  };
}

function guardDirectory(tx: Transaction, companyId: string): GuardDirectory {
  return {
    async lockAssignable(userId) {
      const [row] = await tx
        .select({ role: users.role, status: users.status })
        .from(users)
        .where(and(eq(users.companyId, companyId), eq(users.id, userId)))
        .for('update');
      return row?.role === 'guard' && row.status !== 'deactivated';
    },
  };
}

export function roundRepository(tx: Transaction, companyId: string): RoundRepository {
  const byId = (id: string) => and(eq(rounds.companyId, companyId), eq(rounds.id, id));
  const ofGuard = (guardId: string | null) =>
    and(eq(rounds.companyId, companyId), guardId ? eq(rounds.guardId, guardId) : undefined);

  return {
    async add(round) {
      await tx.insert(rounds).values(toRow(round));
    },
    async update(round) {
      await tx.update(rounds).set(toRow(round)).where(byId(round.id));
    },
    async findById(id) {
      const [row] = await tx.select().from(rounds).where(byId(id));
      return row ? toRound(row) : null;
    },
    async findByIdForUpdate(id) {
      const [row] = await tx.select().from(rounds).where(byId(id)).for('update');
      return row ? toRound(row) : null;
    },
    async activeBetween({ guardId, from, until }) {
      const rows = await tx
        .select()
        .from(rounds)
        .where(
          and(
            ofGuard(guardId),
            eq(rounds.status, 'active'),
            or(isNull(rounds.endsOn), gte(rounds.endsOn, from)),
            until ? lte(rounds.startsOn, until) : undefined,
          ),
        );
      return rows.map(toRound);
    },
    async list({ guardId, status, limit, after }) {
      const rows = await tx
        .select()
        .from(rounds)
        .where(
          and(
            ofGuard(guardId),
            eq(rounds.status, status),
            after ? gt(rounds.id, after) : undefined,
          ),
        )
        .orderBy(asc(rounds.id))
        .limit(limit);
      return rows.map(toRound);
    },
  };
}

function toRow(round: Round): typeof rounds.$inferInsert {
  const { startsOn, endsOn, startTime, endTime, weekdays, timeZone } = round.schedule.props;
  return {
    id: round.id,
    companyId: round.companyId,
    guardId: round.guardId,
    title: round.title,
    checkpoints: [...round.checkpoints],
    startsOn,
    endsOn: weekdays.length === 0 ? startsOn : endsOn,
    startTime,
    endTime,
    weekdays: [...weekdays],
    timeZone,
    status: round.status,
    cancelledAt: round.cancelledAt,
    createdAt: round.createdAt,
  };
}

function toRound(row: typeof rounds.$inferSelect): Round {
  const { startsOn, endsOn, startTime, endTime, weekdays, timeZone, ...rest } = row;
  return Round.restore({
    ...rest,
    schedule: Schedule.restore({
      startsOn,
      endsOn: weekdays.length === 0 ? null : endsOn,
      startTime,
      endTime,
      weekdays,
      timeZone,
    }),
  });
}
