import { Roboto_400Regular, Roboto_500Medium } from '@expo-google-fonts/roboto';
import { Saira_600SemiBold } from '@expo-google-fonts/saira';
import { useFonts } from 'expo-font';
import { addNetworkStateListener } from 'expo-network';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { registerBackgroundSync } from '../device/background-sync';
import { resumeTracking } from '../device/rounds';
import { open, sync } from '../device/services';
import { useSessionState } from '../ui/hooks';
import { Loading } from '../ui/kit';
import { fonts, useColors } from '../ui/theme';
import { TodayProvider } from '../ui/today-provider';

void SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const state = useSessionState();
  const [fontsLoaded, fontsFailed] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Saira_600SemiBold,
  });
  const ready = state.status !== 'loading' && (fontsLoaded || fontsFailed !== null);

  useEffect(() => {
    const wakeUp = async () => {
      await open();
      await resumeTracking();
      await sync();
    };
    void wakeUp();
    void registerBackgroundSync();
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') void wakeUp();
    });
    const network = addNetworkStateListener(({ isConnected }) => {
      if (isConnected) void sync();
    });
    return () => {
      app.remove();
      network.remove();
    };
  }, []);

  const guardId = state.status === 'signed-in' ? state.user.id : null;
  useEffect(() => {
    if (guardId) void sync();
  }, [guardId]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return <Loading />;
  return (
    <>
      <StatusBar style="auto" />
      {guardId ? (
        <TodayProvider key={guardId} guardId={guardId}>
          <Screens signedIn />
        </TodayProvider>
      ) : (
        <Screens signedIn={false} />
      )}
    </>
  );
}

function Screens({ signedIn }: { signedIn: boolean }) {
  const colors = useColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.heading },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" options={{ title: 'Rondas de hoje' }} />
        <Stack.Screen name="ronda/[roundId]/[date]" options={{ title: 'Ronda' }} />
        <Stack.Screen name="ler-qr-code" options={{ title: 'Ler QR code' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="entrar" options={{ headerShown: false, title: 'Entrar' }} />
        <Stack.Screen name="esqueci-a-senha" options={{ title: 'Esqueci a senha' }} />
      </Stack.Protected>
    </Stack>
  );
}
