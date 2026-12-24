export interface Position {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_METERS = 6_371_008.8;

/** Distância pela fórmula de haversine. O erro, abaixo de 0,5%, é menor que o do GPS. */
export function distanceInMeters(a: Position, b: Position): number {
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const h =
    Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isPosition({ latitude, longitude }: Position): boolean {
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Acima disso, a leitura não prova que a pessoa esteve no ponto. */
const MAX_ACCURACY_METERS = 50;

export interface Reading extends Position {
  accuracyMeters: number;
  /** O sistema do celular informou que a localização é simulada. */
  mocked: boolean;
}

/** A regra da visita. O celular a usa para mostrar na hora, e a API, para valer. */
export function confirmsPresence(
  reading: Reading,
  checkpoint: Position & { radiusMeters: number },
): boolean {
  return (
    !reading.mocked &&
    reading.accuracyMeters <= MAX_ACCURACY_METERS &&
    distanceInMeters(reading, checkpoint) <= checkpoint.radiusMeters
  );
}
