import { forbidden } from '../../identity/application/errors.js';
import type { User } from '../../identity/domain/user.js';
import type { Clock } from '../../shared/application/ports.js';
import { checkpointNotFound, roundNotFound } from './errors.js';
import type { CheckpointCode, CodeGenerator, RoundAuditor, RoundStore } from './ports.js';

/** Gera o QR code de um ponto. Se já havia um, o anterior deixa de valer. */
export class IssueCheckpointCode {
  constructor(
    private readonly store: RoundStore,
    private readonly auditor: RoundAuditor,
    private readonly codes: CodeGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, roundId: string, checkpointId: string): Promise<CheckpointCode> {
    if (!actor.can('rounds:manage')) throw forbidden();
    return this.store.run(actor.companyId, async (repositories) => {
      const round = await repositories.rounds.findByIdForUpdate(roundId);
      if (!round) throw roundNotFound();
      round.assertActive();
      if (!round.checkpoints.some((c) => c.id === checkpointId)) throw checkpointNotFound();

      const issued = { checkpointId, code: this.codes.next(), issuedAt: this.clock.now() };
      await repositories.codes.save(roundId, issued);
      await this.auditor.record(repositories, 'checkpoint_code.issued', {
        actorId: actor.id,
        targetId: checkpointId,
      });
      return issued;
    });
  }
}

/** Só para quem gerencia rondas: um vigilante com o código confirmaria o ponto sem ir até ele. */
export class ListCheckpointCodes {
  constructor(private readonly store: RoundStore) {}

  async execute(actor: User, roundId: string): Promise<CheckpointCode[]> {
    if (!actor.can('rounds:manage')) throw forbidden();
    return this.store.run(actor.companyId, async ({ rounds, codes }) => {
      const round = await rounds.findById(roundId);
      if (!round) throw roundNotFound();
      const current = new Set(round.checkpoints.map((c) => c.id));
      return (await codes.ofRound(roundId)).filter((c) => current.has(c.checkpointId));
    });
  }
}
