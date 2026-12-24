import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';
import { randomUUID } from 'expo-crypto';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { journal, sync } from './services';
import { startTracking, stopTracking } from './tracking';

/** Algo que a própria pessoa pode resolver. */
export class LocationProblem extends Error {
  constructor(
    message: string,
    readonly inSettings: boolean,
  ) {
    super(message);
  }
}

async function requireLocation(): Promise<void> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new LocationProblem('Para fazer a ronda, permita o uso da localização.', true);
  }
  if (permission.android?.accuracy === 'coarse') {
    throw new LocationProblem('Para confirmar os pontos, permita a localização precisa.', true);
  }
  if (Platform.OS !== 'web' && !(await Location.hasServicesEnabledAsync())) {
    throw new LocationProblem('Ligue a localização do celular e tente de novo.', false);
  }
}

export async function beginRound(item: AgendaItemDto, guardId: string): Promise<void> {
  await requireLocation();
  await journal.start({ id: randomUUID(), guardId, item, startedAt: new Date() });
  await startTracking();
  void sync();
}

/** Segue neste celular uma ronda que começou em outro. */
export async function continueHere(item: AgendaItemDto, execution: ExecutionDto): Promise<void> {
  await requireLocation();
  await journal.adopt(item, execution);
  await startTracking();
}

export async function finishRound(id: string): Promise<void> {
  await journal.finish(id, new Date());
  await stopTracking();
  void sync();
}

/** O sistema pode ter fechado o app, ou o celular pode ter sido reiniciado durante a ronda. */
export async function resumeTracking(): Promise<void> {
  await journal.closeOverdue(new Date());
  if (!(await journal.active())) return;
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) await startTracking();
}
