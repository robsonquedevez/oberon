import { type AgendaItemDto, EARLY_START_MINUTES, type ExecutionDto } from '@oberon/contracts';
import { distanceInMeters, type Position } from '@oberon/geo';

export type Visit = ExecutionDto['checkpoints'][number];

export function canStart(item: AgendaItemDto, now: Date): boolean {
  const opensAt = Date.parse(item.startsAt) - EARLY_START_MINUTES * 60_000;
  return now.getTime() >= opensAt && now.getTime() <= Date.parse(item.endsAt);
}

/** Junta a resposta do servidor com as visitas que o celular viu e talvez ainda não enviou. */
export function mergeVisits(
  item: AgendaItemDto,
  execution: ExecutionDto | null,
  local: Record<string, string>,
): Visit[] {
  const known: Visit[] =
    execution?.checkpoints ??
    item.round.checkpoints.map((c) => ({ ...c, visitedAt: null, visitMethod: null }));
  return known.map((visit) => {
    const seenAt = local[visit.id];
    return seenAt && visit.visitMethod !== 'gps'
      ? { ...visit, visitedAt: seenAt, visitMethod: 'gps' as const }
      : visit;
  });
}

const DIRECTIONS = [
  'ao norte',
  'a nordeste',
  'a leste',
  'a sudeste',
  'ao sul',
  'a sudoeste',
  'a oeste',
  'a noroeste',
];

/** Por exemplo, "120 m a nordeste". */
export function directionTo(from: Position, to: Position): string {
  const meters = distanceInMeters(from, to);
  // Tão perto, o erro do GPS é maior do que a distância, e a direção enganaria.
  if (meters < 10) return 'a menos de 10 m';
  const north = to.latitude - from.latitude;
  const east = (to.longitude - from.longitude) * Math.cos((from.latitude * Math.PI) / 180);
  const eighths = Math.round(Math.atan2(east, north) / (Math.PI / 4));
  const distance =
    meters < 1000
      ? `${Math.round(meters / 10) * 10} m`
      : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
  return `${distance} ${DIRECTIONS[(eighths + 8) % 8]}`;
}
