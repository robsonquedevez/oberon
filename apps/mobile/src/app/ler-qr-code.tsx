import { type BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { confirmByCode, type ScanResult } from '../core/confirm-by-code';
import { journal, synchronizer } from '../device/services';
import { Button, Loading, Notice, Screen, Text } from '../ui/kit';

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [state, setState] = useState<'scanning' | 'checking' | ScanResult>('scanning');
  // A câmera avisa várias vezes por segundo, antes de a tela mudar.
  const busy = useRef(false);

  const scanned = async ({ data }: BarcodeScanningResult) => {
    if (busy.current) return;
    busy.current = true;
    setState('checking');
    const active = await journal.active();
    setState(
      active
        ? await confirmByCode(journal, synchronizer, {
            executionId: active.id,
            code: data,
            now: new Date(),
          })
        : { result: 'refused', reason: 'Não há ronda em andamento neste celular.' },
    );
  };
  const scanAgain = () => {
    busy.current = false;
    setState('scanning');
  };

  if (!permission) return <Loading />;
  if (!permission.granted) {
    return (
      <Screen>
        <Text>Para ler o QR code do ponto, permita o uso da câmera.</Text>
        <Button
          label={permission.canAskAgain ? 'Permitir câmera' : 'Abrir ajustes'}
          onPress={() =>
            void (permission.canAskAgain ? requestPermission() : Linking.openSettings())
          }
        />
      </Screen>
    );
  }
  if (state === 'scanning') {
    return (
      <View style={{ flex: 1 }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={(result) => void scanned(result)}
        />
        <View style={{ padding: 16 }}>
          <Text>Aponte a câmera para o QR code do ponto.</Text>
        </View>
      </View>
    );
  }
  if (state === 'checking') return <Loading />;
  return (
    <Screen>
      <Result state={state} />
      <Button label="Voltar para a ronda" onPress={() => router.back()} />
      <Button label="Ler outro QR code" look="outlined" onPress={scanAgain} />
    </Screen>
  );
}

function Result({ state }: { state: ScanResult }) {
  switch (state.result) {
    case 'confirmed':
      return (
        <Notice color="success">
          {state.checkpoint
            ? `Registro manual feito: ${state.checkpoint}.`
            : 'Este ponto já estava confirmado.'}
        </Notice>
      );
    case 'refused':
      return <Notice color="error">{state.reason}</Notice>;
    case 'stored':
      return (
        <Notice color="warning">
          Leitura guardada. Sem internet, o código será conferido quando a conexão voltar.
        </Notice>
      );
  }
}
