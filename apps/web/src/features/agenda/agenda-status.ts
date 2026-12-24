import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';

export type AgendaStatus = ExecutionDto['status'] | 'scheduled' | 'late' | 'missed';

export interface AgendaRow {
  item: AgendaItemDto;
  execution: ExecutionDto | null;
  status: AgendaStatus;
}

const LATE_AFTER = 10 * 60 * 1000;

export function agendaRows(
  items: AgendaItemDto[],
  executions: ExecutionDto[],
  now: Date,
): AgendaRow[] {
  const byOccurrence = new Map(executions.map((e) => [`${e.roundId} ${e.date}`, e]));
  return items.map((item) => {
    const execution = byOccurrence.get(`${item.round.id} ${item.date}`) ?? null;
    return { item, execution, status: execution?.status ?? statusWithoutExecution(item, now) };
  });
}

function statusWithoutExecution(item: AgendaItemDto, now: Date): AgendaStatus {
  if (now > new Date(item.endsAt)) return 'missed';
  return now.getTime() > Date.parse(item.startsAt) + LATE_AFTER ? 'late' : 'scheduled';
}
