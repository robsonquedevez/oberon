import { and, asc, eq, gt, gte, lte } from 'drizzle-orm';
import {
  checkpointCodeRepository,
  roundRepository,
} from '../../rounds/infrastructure/postgres-rounds.js';
import type { Transaction } from '../../shared/infrastructure/database.js';
import { executions, trackPoints } from '../../shared/infrastructure/schema.js';
import type {
  ExecutionRepositories,
  ExecutionRepository,
  TrackRepository,
} from '../application/ports.js';
import { Execution } from '../domain/execution.js';

export function executionRepositories(tx: Transaction, companyId: string): ExecutionRepositories {
  return {
    executions: executionRepository(tx, companyId),
    tracks: trackRepository(tx, companyId),
    rounds: roundRepository(tx, companyId),
    codes: checkpointCodeRepository(tx, companyId),
  };
}

function executionRepository(tx: Transaction, companyId: string): ExecutionRepository {
  const byId = (id: string) => and(eq(executions.companyId, companyId), eq(executions.id, id));

  return {
    async addIfAbsent(execution) {
      const added = await tx
        .insert(executions)
        .values(toRow(execution))
        .onConflictDoNothing()
        .returning({ id: executions.id });
      return added.length > 0;
    },
    async update(execution) {
      const { checkpoints, finishedAt } = toRow(execution);
      await tx.update(executions).set({ checkpoints, finishedAt }).where(byId(execution.id));
    },
    async findById(id) {
      const [row] = await tx.select().from(executions).where(byId(id));
      return row ? toExecution(row) : null;
    },
    async findByIdForUpdate(id) {
      const [row] = await tx.select().from(executions).where(byId(id)).for('update');
      return row ? toExecution(row) : null;
    },
    async list({ from, to, roundId, guardId, limit, after }) {
      const rows = await tx
        .select()
        .from(executions)
        .where(
          and(
            eq(executions.companyId, companyId),
            gte(executions.date, from),
            lte(executions.date, to),
            roundId ? eq(executions.roundId, roundId) : undefined,
            guardId ? eq(executions.guardId, guardId) : undefined,
            after ? gt(executions.id, after) : undefined,
          ),
        )
        .orderBy(asc(executions.id))
        .limit(limit);
      return rows.map(toExecution);
    },
  };
}

function trackRepository(tx: Transaction, companyId: string): TrackRepository {
  return {
    async append(executionId, points) {
      await tx
        .insert(trackPoints)
        .values(points.map((p) => ({ ...p, companyId, executionId })))
        .onConflictDoNothing();
    },
    read(executionId) {
      return tx
        .select({
          recordedAt: trackPoints.recordedAt,
          latitude: trackPoints.latitude,
          longitude: trackPoints.longitude,
          accuracyMeters: trackPoints.accuracyMeters,
          mocked: trackPoints.mocked,
        })
        .from(trackPoints)
        .where(and(eq(trackPoints.companyId, companyId), eq(trackPoints.executionId, executionId)))
        .orderBy(asc(trackPoints.recordedAt));
    },
  };
}

function toRow(e: Execution): typeof executions.$inferInsert {
  return {
    id: e.id,
    companyId: e.companyId,
    roundId: e.roundId,
    guardId: e.guardId,
    date: e.date,
    roundTitle: e.roundTitle,
    timeZone: e.timeZone,
    plannedStart: e.plannedStart,
    plannedEnd: e.plannedEnd,
    checkpoints: e.checkpoints.map((c) => ({
      ...c,
      visitedAt: c.visitedAt?.toISOString() ?? null,
    })),
    startedAt: e.startedAt,
    finishedAt: e.finishedAt,
    receivedAt: e.receivedAt,
  };
}

function toExecution(row: typeof executions.$inferSelect): Execution {
  return Execution.restore({
    ...row,
    checkpoints: row.checkpoints.map((c) => ({
      ...c,
      visitedAt: c.visitedAt ? new Date(c.visitedAt) : null,
      // Visitas gravadas antes de existir o QR code vieram todas do GPS.
      visitMethod: c.visitMethod ?? (c.visitedAt ? 'gps' : null),
    })),
  });
}
