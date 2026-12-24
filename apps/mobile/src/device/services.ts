import { allExecutions, localToday, withQuery } from '@oberon/client';
import type { AgendaDto } from '@oberon/contracts';
import { Journal } from '../core/journal';
import { Recorder } from '../core/recorder';
import { roundsApi } from '../core/rounds-api';
import { Session } from '../core/session';
import { Synchronizer } from '../core/synchronizer';
import { Today } from '../core/today';
import { sqliteDb } from './sqlite';
import { vault } from './vault';

const KEEP_ON_PHONE = 7 * 24 * 60 * 60 * 1000;
const SYNC_INTERVAL = 30_000;

/** As peças do app, montadas uma única vez para as telas e para as tarefas em segundo plano. */
export const journal = new Journal(sqliteDb('oberon.db'));
export const session = new Session({
  vault,
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3333',
});
export const recorder = new Recorder(journal);
export const synchronizer = new Synchronizer(roundsApi(session.api), journal);
export const today = new Today(
  {
    agenda: async (date) =>
      (await session.api.get<AgendaDto>(withQuery('/v1/agenda', { date }))).items,
    executions: (period) => allExecutions(session.api, period),
  },
  journal,
  localToday,
);

let opened: Promise<void> | null = null;

/** Chame antes de usar qualquer peça. */
export function open(): Promise<void> {
  opened ??= (async () => {
    await journal.open();
    await journal.prune(new Date(Date.now() - KEEP_ON_PHONE));
    await session.open();
  })();
  return opened;
}

let lastSync = 0;

export async function sync(): Promise<void> {
  await open();
  if (session.state.status !== 'signed-in') return;
  lastSync = Date.now();
  await synchronizer.run(session.state.user.id);
}

/** Para quem chama a toda hora, como o GPS: poupa bateria e dados. */
export async function syncIfDue(): Promise<void> {
  if (Date.now() - lastSync >= SYNC_INTERVAL) await sync();
}
