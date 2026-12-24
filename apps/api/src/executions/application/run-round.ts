import type { User } from '../../identity/domain/user.js';
import { roundNotFound } from '../../rounds/application/errors.js';
import type { LocalDate } from '../../rounds/domain/calendar.js';
import type { Clock } from '../../shared/application/ports.js';
import { Execution, type TrackPoint } from '../domain/execution.js';
import { alreadyStarted, executionNotFound } from './errors.js';
import type { ExecutionRepositories, ExecutionStore } from './ports.js';

/** O celular gera o id, para poder começar sem internet e reenviar sem duplicar. */
export class StartExecution {
  constructor(
    private readonly store: ExecutionStore,
    private readonly clock: Clock,
  ) {}

  execute(
    actor: User,
    input: { id: string; roundId: string; date: LocalDate; startedAt: Date },
  ): Promise<Execution> {
    return this.store.run(actor.companyId, async ({ executions, rounds }) => {
      const isSame = (e: Execution | null): e is Execution =>
        e?.guardId === actor.id && e.roundId === input.roundId && e.date === input.date;

      const existing = await executions.findById(input.id);
      if (isSame(existing)) return existing;

      const round = await rounds.findById(input.roundId);
      if (!round || round.guardId !== actor.id) throw roundNotFound();
      const execution = Execution.start({ ...input, round, now: this.clock.now() });
      if (await executions.addIfAbsent(execution)) return execution;

      // Outro pedido gravou primeiro: pode ser o reenvio deste mesmo início.
      const winner = await executions.findById(input.id);
      if (isSame(winner)) return winner;
      throw alreadyStarted();
    });
  }
}

export class RecordTrack {
  constructor(
    private readonly store: ExecutionStore,
    private readonly clock: Clock,
  ) {}

  execute(
    actor: User,
    executionId: string,
    points: readonly TrackPoint[],
  ): Promise<{ execution: Execution; accepted: number; ignored: number }> {
    return this.store.run(actor.companyId, async (repositories) => {
      const current = await lockOwn(repositories, actor, executionId);
      const { execution, accepted } = current.record(points, this.clock.now());
      if (accepted.length > 0) {
        await repositories.tracks.append(executionId, accepted);
        await repositories.executions.update(execution);
      }
      return { execution, accepted: accepted.length, ignored: points.length - accepted.length };
    });
  }
}

export class ConfirmByCode {
  constructor(
    private readonly store: ExecutionStore,
    private readonly clock: Clock,
  ) {}

  execute(
    actor: User,
    executionId: string,
    input: { code: string; visitedAt: Date },
  ): Promise<Execution> {
    return this.store.run(actor.companyId, async (repositories) => {
      const current = await lockOwn(repositories, actor, executionId);
      const checkpointId = await repositories.codes.findCheckpoint(input.code);
      const confirmed = current.confirmByCode(checkpointId, input.visitedAt, this.clock.now());
      if (confirmed !== current) await repositories.executions.update(confirmed);
      return confirmed;
    });
  }
}

export class FinishExecution {
  constructor(
    private readonly store: ExecutionStore,
    private readonly clock: Clock,
  ) {}

  execute(actor: User, executionId: string, finishedAt: Date): Promise<Execution> {
    return this.store.run(actor.companyId, async (repositories) => {
      const current = await lockOwn(repositories, actor, executionId);
      const finished = current.finish(finishedAt, this.clock.now());
      if (finished !== current) await repositories.executions.update(finished);
      return finished;
    });
  }
}

async function lockOwn(
  { executions }: ExecutionRepositories,
  actor: User,
  executionId: string,
): Promise<Execution> {
  const execution = await executions.findByIdForUpdate(executionId);
  if (!execution || execution.guardId !== actor.id) throw executionNotFound();
  return execution;
}
