import * as Location from 'expo-location';
import { handleLocations } from './handle-locations';

let watching: Promise<Location.LocationSubscription> | null = null;

/** Só para ver as telas no computador: o navegador não grava em segundo plano. */
export async function startTracking(): Promise<void> {
  watching ??= Location.watchPositionAsync({ accuracy: Location.Accuracy.High }, (location) => {
    void handleLocations([location]).then((next) => {
      if (next === 'stop') void stopTracking();
    });
  });
  await watching;
}

export async function stopTracking(): Promise<void> {
  const subscription = await watching;
  watching = null;
  subscription?.remove();
}
