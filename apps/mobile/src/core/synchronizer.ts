import { ApiError, errorMessage } from '@oberon/client';
import {
  type ExecutionDto,
  type FinishExecutionInput,
  type ManualVisitInput,
  MAX_TRACK_BATCH,
  type StartExecutionInput,
} from '@oberon/contracts';
import type { Journal, LocalExecution, StoredPoint } from './journal';
import { Listeners } from './listeners';

/** O que o celular envia sobre uma ronda. Todos os pedidos podem ser repetidos sem duplicar. */
export interface RoundsApi {
  start(id: string, body: StartExecutionInput): Promise<ExecutionDto>;
  sendPoints(id: string, points: StoredPoint[]): Promise<ExecutionDto>;
  confirmByCode(id: string, body: ManualVisitInput): Promise<ExecutionDto>;
  finish(id: string, body: FinishExecutionInput): Promise<ExecutionDto>;
}

/** `waiting`: ainda há o que enviar, por falta de conexão ou de sessão. */
export type SyncResult = 'done' | 'waiting';

/** Leva para o servidor o que está guardado no celular. */
export class Synchronizer {
  private running: Promise<SyncResult> | null = null;
  private again = false;
  /** O que impediu o último envio. */
  problem: string | null = null;
  private readonly listeners = new Listeners();

  constructor(
    private readonly api: RoundsApi,
    private readonly journal: Journal,
  ) {}

  /** Avisa quando `problem` muda. */
  subscribe = (listener: () => void): (() => void) => this.listeners.add(listener);

  /** Só envia o que é de quem está conectado: o celular pode ser compartilhado. */
  run(guardId: string): Promise<SyncResult> {
    this.again = this.running !== null;
    this.running ??= this.sendUntilQuiet(guardId).finally(() => (this.running = null));
    return this.running;
  }

  /** Um pedido feito durante o envio pode trazer algo que ele já deixou para trás. */
  private async sendUntilQuiet(guardId: string): Promise<SyncResult> {
    let result: SyncResult;
    do {
      this.again = false;
      result = await this.sendAll(guardId);
    } while (this.again && result === 'done');
    return result;
  }

  private async sendAll(guardId: string): Promise<SyncResult> {
    for (const execution of await this.journal.pending(guardId)) {
      try {
        await this.send(execution);
      } catch (error) {
        if (!isRefusal(error)) {
          this.report(errorMessage(error));
          return 'waiting';
        }
        await this.journal.refuse(execution.id, error.message);
      }
    }
    this.report(null);
    return 'done';
  }

  private report(problem: string | null): void {
    this.problem = problem;
    this.listeners.notify();
  }

  private async send(local: LocalExecution): Promise<void> {
    const { id, item } = local;
    if (!local.startSent) {
      const body = { roundId: item.round.id, date: item.date, startedAt: local.startedAt };
      await this.journal.saveAnswer(id, await this.api.start(id, body));
      await this.journal.markStartSent(id);
    }

    for (;;) {
      const points = await this.journal.points(id, MAX_TRACK_BATCH);
      if (points.length === 0) break;
      await this.journal.saveAnswer(id, await this.api.sendPoints(id, points));
      await this.journal.removePoints(id, points);
    }

    for (const { code, visitedAt, refusal } of await this.journal.scans(id)) {
      if (refusal) continue;
      try {
        const answer = await this.api.confirmByCode(id, { code, visitedAt });
        await this.journal.saveAnswer(id, answer);
        await this.journal.removeScan(id, code);
      } catch (error) {
        if (!isRefusal(error)) throw error;
        await this.journal.refuseScan(id, code, error.message);
      }
    }

    // O fim pode ter sido marcado durante este envio: nesse caso, vai no próximo.
    if (local.finishedAt) {
      const answer = await this.api.finish(id, { finishedAt: local.finishedAt });
      await this.journal.saveAnswer(id, answer);
      await this.journal.markFinishSent(id);
    } else if (local.closed) {
      await this.journal.markFinishSent(id);
    }
  }
}

/** Recusa é uma resposta que não vai mudar se o pedido for repetido. */
function isRefusal(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 408, 429].includes(error.status) &&
    // O relógio adiantado se resolve com o tempo ou quando a pessoa o acerta.
    error.code !== 'CLOCK_AHEAD'
  );
}
