import type { Position } from '@oberon/geo';
import { Linking, Platform } from 'react-native';

/** Abre o ponto no aplicativo de mapas do celular. */
export async function openMap(point: Position & { name: string }): Promise<void> {
  const place = `${point.latitude},${point.longitude}`;
  const name = encodeURIComponent(point.name);
  const url = Platform.select({
    ios: `https://maps.apple.com/?ll=${place}&q=${name}`,
    android: `geo:0,0?q=${place}(${name})`,
    default: `https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}`,
  });
  await Linking.openURL(url);
}
