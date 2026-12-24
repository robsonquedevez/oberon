import { confirmsPresence, distanceInMeters, type Reading as GeoReading } from '@oberon/geo';
import type { Journal } from './journal';
import { Listeners } from './listeners';

export interface Reading extends GeoReading {
  recordedAt: Date;
}

const INTERVAL = 10_000;
const STEP_METERS = 5;

/** Recebe as localizações do sistema, com o app aberto ou em segundo plano. */
export class Recorder {
  private lastKept: { executionId: string; reading: Reading } | null = null;

  private readonly listeners = new Listeners();
  /** A última localização recebida, para orientar o vigilante. */
  latest: Reading | null = null;

  constructor(private readonly journal: Journal) {}

  subscribe = (listener: () => void): (() => void) => this.listeners.add(listener);

  /** `stop`: não há ronda para gravar, e o GPS deve ser desligado. */
  async record(readings: readonly Reading[], now: Date): Promise<'continue' | 'stop'> {
    await this.journal.closeOverdue(now);
    const active = await this.journal.active();
    if (!active) return 'stop';
    const { id, item } = active;
    this.latest = readings.at(-1) ?? this.latest;
    this.listeners.notify();

    const visited = await this.journal.visits(id);
    for (const reading of readings) {
      if (reading.recordedAt < new Date(active.startedAt)) continue;
      const recordedAt = reading.recordedAt.toISOString();

      const reached = item.round.checkpoints.filter(
        (c) => !visited[c.id] && confirmsPresence(reading, c),
      );
      // A leitura que prova uma visita vai sempre para o servidor, que é quem decide.
      if (reached.length > 0 || this.isWorthKeeping(id, reading)) {
        await this.journal.addPoint(id, { ...reading, recordedAt });
        this.lastKept = { executionId: id, reading };
      }
      for (const checkpoint of reached) {
        await this.journal.addVisit(id, checkpoint.id, recordedAt);
        visited[checkpoint.id] = recordedAt;
      }
    }
    return 'continue';
  }

  /** Poupa bateria e dados: parado, um ponto a cada dez segundos basta. */
  private isWorthKeeping(executionId: string, reading: Reading): boolean {
    if (this.lastKept?.executionId !== executionId) return true;
    const last = this.lastKept.reading;
    const elapsed = reading.recordedAt.getTime() - last.recordedAt.getTime();
    return Math.abs(elapsed) >= INTERVAL || distanceInMeters(last, reading) >= STEP_METERS;
  }
}
