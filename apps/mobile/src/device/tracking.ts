import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { handleLocations } from './handle-locations';

const TASK = 'oberon-ronda';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  // Erros do GPS são passageiros, como dentro de um prédio: a próxima leitura resolve.
  if (error) return;
  if ((await handleLocations(data.locations)) === 'stop') await stopTracking();
});

/** Funciona com a tela apagada. No Android, uma notificação fica visível durante a ronda. */
export async function startTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 5000,
    distanceInterval: 0,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Ronda em andamento',
      notificationBody: 'O Oberon está registrando seu trajeto.',
      notificationColor: '#2446c0',
    },
  });
}

export async function stopTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}
