import { forbidden } from '../../identity/application/errors.js';
import type { User } from '../../identity/domain/user.js';
import { roundNotFound } from '../../rounds/application/errors.js';
import type { LocalDate } from '../../rounds/domain/calendar.js';
import type { Clock } from '../../shared/application/ports.js';
import type { Execution, TrackPoint } from '../domain/execution.js';
import { assertPeriod, buildReport, type Report } from '../domain/report.js';
import { executionNotFound } from './errors.js';
import type { ExecutionStore } from './ports.js';

export class ListExecutions {
  constructor(private readonly store: ExecutionStore) {}

  async execute(
    actor: User,
    query: {
      from: LocalDate;
      to: LocalDate;
      roundId: string | null;
      guardId: string | null;
      limit: number;
      cursor: string | null;
    },
  ): Promise<{ executions: Execution[]; nextCursor: string | null }> {
    assertPeriod(query.from, query.to);
    const { cursor, limit, ...filter } = query;
    // Pede uma a mais para saber se existe próxima página.
    const found = await this.store.run(actor.companyId, ({ executions }) =>
      executions.list({
        ...filter,
        guardId: actor.can('rounds:manage') ? query.guardId : actor.id,
        limit: limit + 1,
        after: cursor,
      }),
    );
    const executions = found.slice(0, limit);
    return {
      executions,
      nextCursor: found.length > limit ? (executions.at(-1)?.id ?? null) : null,
    };
  }
}

export class GetTrack {
  constructor(private readonly store: ExecutionStore) {}

  execute(
    actor: User,
    executionId: string,
  ): Promise<{ execution: Execution; points: TrackPoint[] }> {
    return this.store.run(actor.companyId, async ({ executions, tracks }) => {
      const execution = await executions.findById(executionId);
      const visible = execution && (actor.can('rounds:manage') || execution.guardId === actor.id);
      if (!visible) throw executionNotFound();
      return { execution, points: await tracks.read(executionId) };
    });
  }
}

export class RoundReport {
  constructor(
    private readonly store: ExecutionStore,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: User,
    query: { roundId: string; from: LocalDate; to: LocalDate },
  ): Promise<Report> {
    if (!actor.can('rounds:manage')) throw forbidden();
    assertPeriod(query.from, query.to);

    return this.store.run(actor.companyId, async ({ executions, rounds }) => {
      const round = await rounds.findById(query.roundId);
      if (!round) throw roundNotFound();
      // Há no máximo uma execução por dia, e o período já é limitado.
      const found = await executions.list({ ...query, limit: 100, after: null });
      return buildReport({ ...query, round, executions: found, now: this.clock.now() });
    });
  }
}
