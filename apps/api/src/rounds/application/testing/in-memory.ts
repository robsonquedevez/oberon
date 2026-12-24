import type { AuditEntry } from '../../../shared/application/ports.js';
import type { Round } from '../../domain/round.js';
import type { CheckpointCode, RoundRepositories, RoundStore } from '../ports.js';

export class InMemoryRoundStore implements RoundStore {
  rounds: Round[] = [];
  audit: AuditEntry[] = [];
  readonly codes = new Map<string, CheckpointCode & { roundId: string }>();
  readonly assignable = new Map<string, string>(); // usuário -> empresa

  run<T>(companyId: string, work: (r: RoundRepositories) => Promise<T>): Promise<T> {
    const own = () => this.rounds.filter((r) => r.companyId === companyId);
    const findById = async (id: string) => own().find((r) => r.id === id) ?? null;
    return work({
      rounds: {
        add: async (round) => void this.rounds.push(round),
        update: async (round) => {
          this.rounds[this.rounds.findIndex((r) => r.id === round.id)] = round;
        },
        findById,
        findByIdForUpdate: findById,
        // Devolve a mais de propósito: o caso de uso não pode depender de um filtro exato.
        activeBetween: async ({ guardId }) =>
          own().filter((r) => r.status === 'active' && (!guardId || r.guardId === guardId)),
        list: async ({ guardId, status, limit, after }) =>
          own()
            .filter((r) => r.status === status && (!guardId || r.guardId === guardId))
            .filter((r) => !after || r.id > after)
            .slice(0, limit),
      },
      codes: {
        save: async (roundId, code) => void this.codes.set(code.checkpointId, { ...code, roundId }),
        ofRound: async (roundId) =>
          [...this.codes.values()]
            .filter((c) => c.roundId === roundId)
            .map(({ checkpointId, code, issuedAt }) => ({ checkpointId, code, issuedAt })),
        findCheckpoint: async (code) =>
          [...this.codes.values()].find((c) => c.code === code)?.checkpointId ?? null,
      },
      guards: { lockAssignable: async (id) => this.assignable.get(id) === companyId },
      audit: { record: async (entry) => void this.audit.push(entry) },
    });
  }
}
