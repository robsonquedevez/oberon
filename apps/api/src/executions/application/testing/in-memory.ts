import type { Round } from '../../../rounds/domain/round.js';
import type { Execution, TrackPoint } from '../../domain/execution.js';
import type { ExecutionRepositories, ExecutionStore } from '../ports.js';

export class InMemoryExecutionStore implements ExecutionStore {
  executions: Execution[] = [];
  rounds: Round[] = [];
  /** Código para ponto. */
  readonly codes = new Map<string, string>();
  readonly tracks = new Map<string, Map<number, TrackPoint>>();

  run<T>(companyId: string, work: (r: ExecutionRepositories) => Promise<T>): Promise<T> {
    const own = () => this.executions.filter((e) => e.companyId === companyId);
    const findById = async (id: string) => own().find((e) => e.id === id) ?? null;
    return work({
      executions: {
        addIfAbsent: async (e) => {
          const taken = this.executions.some(
            (x) => x.id === e.id || (x.roundId === e.roundId && x.date === e.date),
          );
          if (!taken) this.executions.push(e);
          return !taken;
        },
        update: async (e) => {
          this.executions[this.executions.findIndex((x) => x.id === e.id)] = e;
        },
        findById,
        findByIdForUpdate: findById,
        list: async ({ from, to, roundId, guardId, limit, after }) =>
          own()
            .filter((e) => e.date >= from && e.date <= to)
            .filter(
              (e) => (!roundId || e.roundId === roundId) && (!guardId || e.guardId === guardId),
            )
            .filter((e) => !after || e.id > after)
            .slice(0, limit),
      },
      tracks: {
        append: async (id, points) => {
          const track = this.tracks.get(id) ?? new Map<number, TrackPoint>();
          for (const p of points) {
            const time = p.recordedAt.getTime();
            if (!track.has(time)) track.set(time, p);
          }
          this.tracks.set(id, track);
        },
        read: async (id) =>
          [...(this.tracks.get(id)?.values() ?? [])].sort(
            (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
          ),
      },
      codes: { findCheckpoint: async (code) => this.codes.get(code) ?? null },
      rounds: {
        findById: async (id) =>
          this.rounds.find((r) => r.id === id && r.companyId === companyId) ?? null,
      },
    });
  }
}
