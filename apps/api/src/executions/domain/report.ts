import { addDays, type LocalDate } from '../../rounds/domain/calendar.js';
import type { Round } from '../../rounds/domain/round.js';
import { DomainError } from '../../shared/domain/domain-error.js';
import type { Execution, ExecutionStatus } from './execution.js';

const MAX_DAYS = 93;

/** `missed`: o horário passou e ninguém começou. `pending`: ainda pode ser feita. */
export type OccurrenceStatus = ExecutionStatus | 'missed' | 'pending';

export interface ReportOccurrence {
  date: LocalDate;
  plannedStart: Date;
  plannedEnd: Date;
  status: OccurrenceStatus;
  execution: Execution | null;
}

export interface Report {
  round: Round;
  occurrences: ReportOccurrence[];
  summary: {
    planned: number;
    executed: number;
    missed: number;
    /** Média só das rondas executadas. Vazia quando não houve nenhuma. */
    averageCoveragePercent: number | null;
  };
}

export function assertPeriod(from: LocalDate, to: LocalDate): void {
  if (to < from || to >= addDays(from, MAX_DAYS)) {
    throw new DomainError(
      'invalid',
      'INVALID_PERIOD',
      `Escolha um período de até ${MAX_DAYS} dias, com o início antes do fim.`,
    );
  }
}

export function buildReport(input: {
  round: Round;
  executions: readonly Execution[];
  from: LocalDate;
  to: LocalDate;
  now: Date;
}): Report {
  const { round, executions, from, to, now } = input;
  assertPeriod(from, to);
  const executedDates = new Set(executions.map((e) => e.date));

  const executed = executions.map((execution): ReportOccurrence => ({
    date: execution.date,
    plannedStart: execution.plannedStart,
    plannedEnd: execution.plannedEnd,
    status: execution.status(now),
    execution,
  }));
  const notExecuted = round.schedule
    .occurrencesBetween(from, to)
    .filter((o) => !executedDates.has(o.date))
    .filter((o) => !round.cancelledAt || o.startsAt < round.cancelledAt)
    .map((o): ReportOccurrence => ({
      date: o.date,
      plannedStart: o.startsAt,
      plannedEnd: o.endsAt,
      status: o.endsAt < now ? 'missed' : 'pending',
      execution: null,
    }));

  const occurrences = [...executed, ...notExecuted].sort((a, b) => (a.date < b.date ? -1 : 1));
  const coverage = executions.reduce((total, e) => total + e.coveragePercent, 0);
  return {
    round,
    occurrences,
    summary: {
      planned: occurrences.length,
      executed: executed.length,
      missed: notExecuted.filter((o) => o.status === 'missed').length,
      averageCoveragePercent:
        executions.length > 0 ? Math.round(coverage / executions.length) : null,
    },
  };
}
