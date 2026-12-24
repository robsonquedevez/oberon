import { type AgendaItemDto, type ExecutionDto, MAX_OVERTIME_HOURS } from '@oberon/contracts';
import type { Db, SqlValue } from './db';
import { Listeners } from './listeners';

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    guard_id TEXT NOT NULL,
    item TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    closed INTEGER NOT NULL DEFAULT 0,
    start_sent INTEGER NOT NULL DEFAULT 0,
    finish_sent INTEGER NOT NULL DEFAULT 0,
    execution TEXT,
    refusal TEXT
  );
  CREATE TABLE IF NOT EXISTS points (
    execution_id TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy_meters REAL NOT NULL,
    mocked INTEGER NOT NULL,
    PRIMARY KEY (execution_id, recorded_at)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS visits (
    execution_id TEXT NOT NULL,
    checkpoint_id TEXT NOT NULL,
    visited_at TEXT NOT NULL,
    PRIMARY KEY (execution_id, checkpoint_id)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS scans (
    execution_id TEXT NOT NULL,
    code TEXT NOT NULL,
    visited_at TEXT NOT NULL,
    refusal TEXT,
    PRIMARY KEY (execution_id, code)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
`;

export interface LocalExecution {
  id: string;
  guardId: string;
  /** A ronda como estava ao começar, para funcionar sem internet. */
  item: AgendaItemDto;
  startedAt: string;
  finishedAt: string | null;
  /** Passou do prazo sem ninguém encerrar. */
  closed: boolean;
  startSent: boolean;
  finishSent: boolean;
  /** Última resposta do servidor. */
  execution: ExecutionDto | null;
  /** Por que o servidor recusou a ronda. */
  refusal: string | null;
}

export interface StoredPoint {
  recordedAt: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  mocked: boolean;
}

export interface Scan {
  code: string;
  visitedAt: string;
  refusal: string | null;
}

interface Row {
  id: string;
  guard_id: string;
  item: string;
  started_at: string;
  finished_at: string | null;
  closed: number;
  start_sent: number;
  finish_sent: number;
  execution: string | null;
  refusal: string | null;
}

/**
 * Tudo o que acontece na ronda é gravado aqui antes de ser enviado. Se o app fechar ou a
 * internet cair, nada se perde. O que o servidor confirma sai do celular.
 */
export class Journal {
  private readonly listeners = new Listeners();

  constructor(private readonly db: Db) {}

  /** Avisa quando algo muda na ronda. */
  subscribe = (listener: () => void): (() => void) => this.listeners.add(listener);

  open(): Promise<void> {
    return this.db.execute(SCHEMA);
  }

  async start(input: {
    id: string;
    guardId: string;
    item: AgendaItemDto;
    startedAt: Date;
  }): Promise<void> {
    await this.write(
      'INSERT INTO executions (id, guard_id, item, started_at) VALUES (?, ?, ?, ?)',
      [input.id, input.guardId, JSON.stringify(input.item), input.startedAt.toISOString()],
    );
  }

  /** Continua aqui uma ronda que começou em outro celular. */
  async adopt(item: AgendaItemDto, execution: ExecutionDto): Promise<void> {
    await this.write(
      `INSERT INTO executions (id, guard_id, item, started_at, start_sent, execution)
       VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT DO NOTHING`,
      [
        execution.id,
        execution.guardId,
        JSON.stringify(item),
        execution.startedAt,
        JSON.stringify(execution),
      ],
    );
  }

  /** A ronda em andamento, de quem quer que seja: o GPS grava mesmo se a sessão terminar. */
  active(): Promise<LocalExecution | null> {
    return this.one(
      'finished_at IS NULL AND closed = 0 AND refusal IS NULL ORDER BY started_at DESC',
    );
  }

  latest(guardId: string): Promise<LocalExecution | null> {
    return this.one('guard_id = ? ORDER BY started_at DESC', [guardId]);
  }

  find(id: string): Promise<LocalExecution | null> {
    return this.one('id = ?', [id]);
  }

  async pending(guardId: string): Promise<LocalExecution[]> {
    const rows = await this.db.all<Row>(
      `SELECT * FROM executions
       WHERE guard_id = ? AND finish_sent = 0 AND refusal IS NULL ORDER BY started_at`,
      [guardId],
    );
    return rows.map(toExecution);
  }

  async all(guardId: string): Promise<LocalExecution[]> {
    const rows = await this.db.all<Row>(
      'SELECT * FROM executions WHERE guard_id = ? ORDER BY started_at',
      [guardId],
    );
    return rows.map(toExecution);
  }

  /** Se ainda há algo desta pessoa que o servidor não recebeu. */
  async hasUnsent(guardId: string): Promise<boolean> {
    const [row] = await this.db.all<{ unsent: number }>(
      `SELECT count(*) AS unsent FROM executions e
       WHERE guard_id = ? AND refusal IS NULL AND finish_sent = 0 AND (
         start_sent = 0 OR finished_at IS NOT NULL
         OR EXISTS (SELECT 1 FROM points WHERE execution_id = e.id)
         OR EXISTS (SELECT 1 FROM scans WHERE execution_id = e.id AND refusal IS NULL))`,
      [guardId],
    );
    return row!.unsent > 0;
  }

  /** Deixa de acompanhar a ronda que passou do prazo. O que foi gravado ainda é enviado. */
  async closeOverdue(now: Date): Promise<void> {
    const active = await this.active();
    if (active && now.getTime() > deadline(active.item)) {
      await this.write('UPDATE executions SET closed = 1 WHERE id = ?', [active.id]);
    }
  }

  async finish(id: string, finishedAt: Date): Promise<void> {
    await this.write('UPDATE executions SET finished_at = ? WHERE id = ? AND finished_at IS NULL', [
      finishedAt.toISOString(),
      id,
    ]);
  }

  async markStartSent(id: string): Promise<void> {
    await this.write('UPDATE executions SET start_sent = 1 WHERE id = ?', [id]);
  }

  async markFinishSent(id: string): Promise<void> {
    await this.write('UPDATE executions SET finish_sent = 1 WHERE id = ?', [id]);
  }

  async saveAnswer(id: string, execution: ExecutionDto): Promise<void> {
    await this.write('UPDATE executions SET execution = ? WHERE id = ?', [
      JSON.stringify(execution),
      id,
    ]);
  }

  /** O servidor não aceita esta ronda, então o trajeto não tem para onde ir. */
  async refuse(id: string, reason: string): Promise<void> {
    await this.write('UPDATE executions SET refusal = ? WHERE id = ?', [reason, id]);
    await this.write('DELETE FROM points WHERE execution_id = ?', [id]);
  }

  async addPoint(id: string, p: StoredPoint): Promise<void> {
    await this.write('INSERT INTO points VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', [
      id,
      p.recordedAt,
      p.latitude,
      p.longitude,
      p.accuracyMeters,
      p.mocked ? 1 : 0,
    ]);
  }

  async points(id: string, limit: number): Promise<StoredPoint[]> {
    const rows = await this.db.all<Omit<StoredPoint, 'mocked'> & { mocked: number }>(
      `SELECT recorded_at AS recordedAt, latitude, longitude, accuracy_meters AS accuracyMeters,
         mocked
       FROM points WHERE execution_id = ? ORDER BY recorded_at LIMIT ?`,
      [id, limit],
    );
    return rows.map((row) => ({ ...row, mocked: row.mocked === 1 }));
  }

  /** Apaga exatamente os enviados: outros podem ter chegado durante o envio. */
  async removePoints(id: string, points: StoredPoint[]): Promise<void> {
    await this.write(
      `DELETE FROM points WHERE execution_id = ?
         AND recorded_at IN (SELECT value FROM json_each(?))`,
      [id, JSON.stringify(points.map((p) => p.recordedAt))],
    );
  }

  /** Mantém a primeira visita. */
  async addVisit(id: string, checkpointId: string, visitedAt: string): Promise<void> {
    await this.write('INSERT INTO visits VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [
      id,
      checkpointId,
      visitedAt,
    ]);
  }

  /** Horário da visita, pelo id do ponto. */
  async visits(id: string): Promise<Record<string, string>> {
    const rows = await this.db.all<{ checkpoint_id: string; visited_at: string }>(
      'SELECT checkpoint_id, visited_at FROM visits WHERE execution_id = ?',
      [id],
    );
    return Object.fromEntries(rows.map((row) => [row.checkpoint_id, row.visited_at]));
  }

  /** Ler de novo um código recusado tenta outra vez. */
  async addScan(id: string, code: string, visitedAt: Date): Promise<void> {
    await this.write(
      `INSERT INTO scans VALUES (?, ?, ?, NULL) ON CONFLICT DO UPDATE
       SET visited_at = excluded.visited_at, refusal = NULL WHERE refusal IS NOT NULL`,
      [id, code, visitedAt.toISOString()],
    );
  }

  scans(id: string): Promise<Scan[]> {
    return this.db.all<Scan>(
      `SELECT code, visited_at AS visitedAt, refusal FROM scans
       WHERE execution_id = ? ORDER BY visited_at`,
      [id],
    );
  }

  async removeScan(id: string, code: string): Promise<void> {
    await this.write('DELETE FROM scans WHERE execution_id = ? AND code = ?', [id, code]);
  }

  async refuseScan(id: string, code: string, reason: string): Promise<void> {
    await this.write('UPDATE scans SET refusal = ? WHERE execution_id = ? AND code = ?', [
      reason,
      id,
      code,
    ]);
  }

  async remember(key: string, value: unknown): Promise<void> {
    await this.db.run(
      'INSERT INTO cache VALUES (?, ?) ON CONFLICT DO UPDATE SET value = excluded.value',
      [key, JSON.stringify(value)],
    );
  }

  async recall<T>(key: string): Promise<T | null> {
    const [row] = await this.db.all<{ value: string }>('SELECT value FROM cache WHERE key = ?', [
      key,
    ]);
    return row ? (JSON.parse(row.value) as T) : null;
  }

  /** Tira do celular as rondas antigas já resolvidas. */
  async prune(before: Date): Promise<void> {
    const old = `SELECT id FROM executions
      WHERE started_at < ? AND (finish_sent = 1 OR refusal IS NOT NULL)`;
    for (const table of ['points', 'visits', 'scans']) {
      await this.db.run(`DELETE FROM ${table} WHERE execution_id IN (${old})`, [
        before.toISOString(),
      ]);
    }
    await this.db.run(`DELETE FROM executions WHERE id IN (${old})`, [before.toISOString()]);
  }

  private async write(sql: string, params: SqlValue[]): Promise<void> {
    await this.db.run(sql, params);
    this.listeners.notify();
  }

  private async one(where: string, params: SqlValue[] = []): Promise<LocalExecution | null> {
    const [row] = await this.db.all<Row>(`SELECT * FROM executions WHERE ${where} LIMIT 1`, params);
    return row ? toExecution(row) : null;
  }
}

export const deadline = (item: AgendaItemDto): number =>
  Date.parse(item.endsAt) + MAX_OVERTIME_HOURS * 60 * 60 * 1000;

function toExecution(row: Row): LocalExecution {
  return {
    id: row.id,
    guardId: row.guard_id,
    item: JSON.parse(row.item) as AgendaItemDto,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    closed: row.closed === 1,
    startSent: row.start_sent === 1,
    finishSent: row.finish_sent === 1,
    execution: row.execution ? (JSON.parse(row.execution) as ExecutionDto) : null,
    refusal: row.refusal,
  };
}
