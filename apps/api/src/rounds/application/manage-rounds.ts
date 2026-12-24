import { forbidden } from '../../identity/application/errors.js';
import type { User } from '../../identity/domain/user.js';
import type { Clock, IdGenerator } from '../../shared/application/ports.js';
import { addDays } from '../domain/calendar.js';
import { type CheckpointInput, Round } from '../domain/round.js';
import { Schedule, type ScheduleProps } from '../domain/schedule.js';
import { guardNotAvailable, roundConflict, roundNotFound } from './errors.js';
import type { RoundAuditor, RoundRepositories, RoundStore } from './ports.js';

export interface CreateRoundInput {
  title: string;
  guardId: string;
  checkpoints: readonly CheckpointInput[];
  schedule: ScheduleProps;
}

export type UpdateRoundInput = { [K in keyof CreateRoundInput]?: CreateRoundInput[K] | undefined };

export class CreateRound {
  constructor(
    private readonly store: RoundStore,
    private readonly auditor: RoundAuditor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, input: CreateRoundInput): Promise<Round> {
    assertCanManage(actor);
    const round = Round.plan({
      id: this.ids.next(),
      companyId: actor.companyId,
      title: input.title,
      guardId: input.guardId,
      checkpoints: input.checkpoints,
      schedule: Schedule.create(input.schedule),
      now: this.clock.now(),
      nextId: () => this.ids.next(),
    });

    await this.store.run(actor.companyId, async (repositories) => {
      await assertGuardIsFree(repositories, round);
      await repositories.rounds.add(round);
      await this.auditor.record(repositories, 'round.created', {
        actorId: actor.id,
        targetId: round.id,
      });
    });
    return round;
  }
}

export class UpdateRound {
  constructor(
    private readonly store: RoundStore,
    private readonly auditor: RoundAuditor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, roundId: string, input: UpdateRoundInput): Promise<Round> {
    assertCanManage(actor);
    const changes = { ...input, schedule: input.schedule && Schedule.create(input.schedule) };

    return this.store.run(actor.companyId, async (repositories) => {
      const round = await repositories.rounds.findByIdForUpdate(roundId);
      if (!round) throw roundNotFound();
      const updated = round.edit(changes, this.clock.now(), () => this.ids.next());

      const assignmentChanged = updated.guardId !== round.guardId || changes.schedule !== undefined;
      if (assignmentChanged) await assertGuardIsFree(repositories, updated);

      await repositories.rounds.update(updated);
      await this.auditor.record(repositories, 'round.updated', {
        actorId: actor.id,
        targetId: roundId,
      });
      return updated;
    });
  }
}

export class CancelRound {
  constructor(
    private readonly store: RoundStore,
    private readonly auditor: RoundAuditor,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, roundId: string): Promise<void> {
    assertCanManage(actor);
    await this.store.run(actor.companyId, async (repositories) => {
      const round = await repositories.rounds.findByIdForUpdate(roundId);
      if (!round) throw roundNotFound();
      if (round.status === 'cancelled') return;
      await repositories.rounds.update(round.cancel(this.clock.now()));
      await this.auditor.record(repositories, 'round.cancelled', {
        actorId: actor.id,
        targetId: roundId,
      });
    });
  }
}

function assertCanManage(actor: User): void {
  if (!actor.can('rounds:manage')) throw forbidden();
}

async function assertGuardIsFree(
  { guards, rounds }: RoundRepositories,
  candidate: Round,
): Promise<void> {
  if (!(await guards.lockAssignable(candidate.guardId))) throw guardNotAvailable();

  const others = await rounds.activeBetween({
    guardId: candidate.guardId,
    // Dois dias de folga cobrem rondas noturnas e diferença de fuso.
    from: addDays(candidate.schedule.props.startsOn, -2),
    until: null,
  });
  const clash = others.find(
    (other) => other.id !== candidate.id && other.schedule.conflictsWith(candidate.schedule),
  );
  if (clash) throw roundConflict(clash.title);
}
