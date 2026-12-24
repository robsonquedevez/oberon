import type { LocationObject } from 'expo-location';
import type { Reading } from '../core/recorder';
import { open, recorder, syncIfDue } from './services';

/** Devolve `stop` quando o GPS pode ser desligado. */
export async function handleLocations(locations: LocationObject[]): Promise<'continue' | 'stop'> {
  await open();
  const next = await recorder.record(locations.map(toReading), new Date());
  await syncIfDue();
  return next;
}

const toReading = ({ timestamp, coords, mocked }: LocationObject): Reading => ({
  recordedAt: new Date(timestamp),
  latitude: coords.latitude,
  longitude: coords.longitude,
  // Sem precisão conhecida, a leitura não serve para confirmar um ponto.
  accuracyMeters: coords.accuracy ?? 10_000,
  mocked: mocked ?? false,
});
