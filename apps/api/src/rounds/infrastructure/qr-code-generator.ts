import { randomBytes } from 'node:crypto';
import type { CodeGenerator } from '../application/ports.js';

/** O prefixo deixa o app recusar na hora um QR code que não é do Oberon. */
export const qrCodeGenerator: CodeGenerator = {
  next: () => `oberon:${randomBytes(16).toString('base64url')}`,
};
