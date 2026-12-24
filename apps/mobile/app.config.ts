import type { ExpoConfig } from 'expo/config';

const { EXPO_PUBLIC_API_URL: apiUrl, EAS_BUILD: isEasBuild } = process.env;
if (isEasBuild && !apiUrl?.startsWith('https://')) {
  throw new Error('Defina EXPO_PUBLIC_API_URL com o endereço https da API.');
}

const BLUE = '#2446c0';

const config: ExpoConfig = {
  name: 'Oberon',
  slug: 'oberon',
  scheme: 'oberon',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'com.oberon.mobile',
    // Só https. A exceção é o computador de desenvolvimento, na rede local.
    infoPlist: {
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
    },
  },
  android: {
    package: 'com.oberon.mobile',
    adaptiveIcon: { foregroundImage: './assets/symbol.png', backgroundColor: BLUE },
    // As rondas guardadas e a sessão não vão para o backup na nuvem.
    allowBackup: false,
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  // O app é para celular. A versão web serve para ver as telas durante o desenvolvimento.
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    ['expo-router', { root: './src/app' }],
    [
      'expo-splash-screen',
      { image: './assets/symbol.png', imageWidth: 240, backgroundColor: BLUE },
    ],
    [
      'expo-location',
      {
        // Basta a permissão "durante o uso": a ronda sempre começa com o app aberto.
        locationWhenInUsePermission:
          'O Oberon registra seu trajeto somente durante a ronda, para confirmar os pontos por onde você passou.',
        locationAlwaysPermission: false,
        locationAlwaysAndWhenInUsePermission: false,
        locationFullAccuracyPermission: false,
        motionUsagePermission: false,
        isIosBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
        androidForegroundServiceIcon: './assets/notification.png',
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'O Oberon usa a câmera para ler o QR code dos pontos da ronda.',
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    'expo-background-task',
    'expo-font',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-sqlite',
  ],
};

export default config;
