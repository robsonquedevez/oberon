import { DatabaseSync } from 'node:sqlite';
import { ApiError } from '@oberon/client';
import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';
import type { Db } from '../core/db';
import { Journal } from '../core/journal';
import type { Reading } from '../core/recorder';
import { type RoundsApi, Synchronizer } from '../core/synchronizer';

export const MINUTE = 60_000;
const START = Date.parse('2026-12-24T12:00:00.000Z');
export const at = (minutes: number) => new Date(START + minutes * MINUTE);

export const gate = { latitude: -22.76, longitude: -47.7 };
export const yard = { latitude: -22.762, longitude: -47.7 };

/** Das 9h às 11h em São Paulo, com dois pontos. */
export const item: AgendaItemDto = {
  date: '2026-12-24',
  startsAt: at(0).toISOString(),
  endsAt: at(120).toISOString(),
  round: {
    id: 'r1',
    title: 'Galpão',
    guardId: 'beto',
    status: 'active',
    checkpoints: [
      { id: 'cp1', name: 'Portaria', ...gate, radiusMeters: 30 },
      { id: 'cp2', name: 'Pátio', ...yard, radiusMeters: 30 },
    ],
    schedule: {
      startsOn: '2026-12-24',
      endsOn: null,
      startTime: '09:00',
      endTime: '11:00',
      weekdays: [],
      timeZone: 'America/Sao_Paulo',
    },
    createdAt: at(-1000).toISOString(),
  },
};

export const reading = (minutes: number, position = gate): Reading => ({
  recordedAt: at(minutes),
  ...position,
  accuracyMeters: 6,
  mocked: false,
});

/** O mesmo SQL do celular, em um SQLite de verdade na memória. */
export function memoryDb(): Db {
  const sqlite = new DatabaseSync(':memory:');
  return {
    execute: async (sql) => sqlite.exec(sql),
    run: async (sql, params = []) => void sqlite.prepare(sql).run(...params),
    all: async <T>(sql: string, params: (string | number | null)[] = []) =>
      sqlite.prepare(sql).all(...params) as T[],
  };
}

/** API de mentira, que pode ficar sem conexão ou recusar um pedido. */
export class FakeApi implements RoundsApi {
  readonly calls: { step: string; body: unknown }[] = [];
  private readonly failures = new Map<string, ApiError>();
  private readonly execution: ExecutionDto;
  onCall: (step: string) => Promise<void> = async () => {};

  constructor() {
    this.execution = {
      id: 'e1',
      roundId: 'r1',
      roundTitle: 'Galpão',
      timeZone: 'America/Sao_Paulo',
      guardId: 'beto',
      date: '2026-12-24',
      status: 'in_progress',
      plannedStart: item.startsAt,
      plannedEnd: item.endsAt,
      startedAt: at(0).toISOString(),
      finishedAt: null,
      receivedAt: at(0).toISOString(),
      durationSeconds: null,
      visitedCount: 0,
      manualCount: 0,
      coveragePercent: 0,
      checkpoints: item.round.checkpoints.map((c) => ({
        ...c,
        visitedAt: null,
        visitMethod: null,
      })),
    };
  }

  /** `step`: start, points, scan ou finish. */
  fail(step: string, status: number, code: string) {
    this.failures.set(step, new ApiError(status, code, `Erro ${code}`));
  }
  recover() {
    this.failures.clear();
  }
  steps = () => this.calls.map((c) => c.step);
  bodies = <T>(step: string) => this.calls.filter((c) => c.step === step).map((c) => c.body as T);

  private async call(step: string, body: unknown): Promise<ExecutionDto> {
    await this.onCall(step);
    const failure = this.failures.get(step);
    if (failure) throw failure;
    this.calls.push({ step, body });
    return this.execution;
  }

  start: RoundsApi['start'] = (_, body) => this.call('start', body);
  sendPoints: RoundsApi['sendPoints'] = (_, points) => this.call('points', points);
  confirmByCode: RoundsApi['confirmByCode'] = async (_, body) => {
    const execution = await this.call('scan', body);
    execution.checkpoints[1] = {
      ...execution.checkpoints[1]!,
      visitedAt: body.visitedAt,
      visitMethod: 'manual',
    };
    return execution;
  };
  finish: RoundsApi['finish'] = (_, body) => this.call('finish', body);
}

export async function setup() {
  const db = memoryDb();
  const journal = new Journal(db);
  await journal.open();
  const api = new FakeApi();
  const synchronizer = new Synchronizer(api, journal);
  const begin = (id = 'e1', guardId = 'beto') =>
    journal.start({ id, guardId, item, startedAt: at(0) });
  return { db, journal, api, synchronizer, begin };
}
