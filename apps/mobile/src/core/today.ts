import { addDays, agendaRows, type AgendaRow, ApiError } from '@oberon/client';
import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';
import type { Journal, LocalExecution } from './journal';

export interface TodaySource {
  agenda(date: string): Promise<AgendaItemDto[]>;
  executions(period: { from: string; to: string }): Promise<ExecutionDto[]>;
}

export interface TodayRow extends AgendaRow {
  /** O que este celular gravou desta ronda. */
  local: LocalExecution | null;
}

interface Snapshot {
  agenda: Record<string, AgendaItemDto[]>;
  executions: ExecutionDto[];
}

/** As rondas do dia, inclusive sem internet. */
export class Today {
  constructor(
    private readonly source: TodaySource,
    private readonly journal: Journal,
    private readonly localDate: () => string,
  ) {}

  async load(guardId: string, now: Date): Promise<{ rows: TodayRow[]; offline: boolean }> {
    await this.journal.closeOverdue(now);
    const offline = !(await this.refresh(guardId));
    return { rows: (await this.read(guardId, now)) ?? [], offline };
  }

  /** Busca no servidor. Devolve false se foi preciso ficar com o que já estava guardado. */
  async refresh(guardId: string): Promise<boolean> {
    const date = this.localDate();
    const tomorrow = addDays(date, 1);
    try {
      const [items, next, executions] = await Promise.all([
        this.source.agenda(date),
        // Para quem começa o turno sem sinal.
        this.source.agenda(tomorrow),
        this.source.executions({ from: addDays(date, -1), to: date }),
      ]);
      const snapshot: Snapshot = { agenda: { [date]: items, [tomorrow]: next }, executions };
      await this.journal.remember(cacheKey(guardId), snapshot);
      return true;
    } catch (error) {
      const unreachable = error instanceof ApiError && (error.status === 0 || error.status >= 500);
      if (unreachable && (await this.read(guardId, new Date()))) return false;
      throw error;
    }
  }

  /** Só o que está no celular. Null se as rondas de hoje nunca chegaram aqui. */
  async read(guardId: string, now: Date): Promise<TodayRow[] | null> {
    const snapshot = await this.journal.recall<Snapshot>(cacheKey(guardId));
    const items = snapshot?.agenda[this.localDate()];
    if (!items) return null;
    const locals = new Map((await this.journal.all(guardId)).map((e) => [occurrence(e.item), e]));
    return agendaRows(items, snapshot.executions, now).map((row) => {
      const local = locals.get(occurrence(row.item)) ?? null;
      return { ...row, local, status: localStatus(local) ?? row.status };
    });
  }
}

const cacheKey = (guardId: string) => `today:${guardId}`;
const occurrence = (item: AgendaItemDto) => `${item.round.id} ${item.date}`;

/** Null quando o celular não sabe mais do que o servidor. */
function localStatus(local: LocalExecution | null): ExecutionDto['status'] | null {
  if (!local || local.refusal !== null) return null;
  if (local.finishedAt) return 'finished';
  return local.closed ? 'unfinished' : 'in_progress';
}
