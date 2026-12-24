import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';

const WIDTH = 640;
const HEIGHT = 480;

/** Grava o vídeo que a câmera de mentira do navegador vai mostrar: o QR code parado. */
export function pointCameraAt(text: string): void {
  const { size, data } = QRCode.create(text).modules;
  const scale = Math.floor(400 / size);
  const left = Math.floor((WIDTH - size * scale) / 2);
  const top = Math.floor((HEIGHT - size * scale) / 2);
  const light = Buffer.alloc(WIDTH * HEIGHT, 235);
  for (let y = 0; y < size * scale; y++) {
    for (let x = 0; x < size * scale; x++) {
      const dark = data[Math.floor(y / scale) * size + Math.floor(x / scale)];
      if (dark) light[(top + y) * WIDTH + left + x] = 16;
    }
  }
  const color = Buffer.alloc((WIDTH * HEIGHT) / 2, 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, color]);
  const header = Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420\n`);
  const folder = join(import.meta.dirname, '../test-results');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'camera.y4m'), Buffer.concat([header, frame, frame]));
}
