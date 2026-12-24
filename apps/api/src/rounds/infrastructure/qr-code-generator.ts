import { randomBytes } from 'node:crypto';
import { QR_CODE_PREFIX } from '@oberon/contracts';
import type { CodeGenerator } from '../application/ports.js';

export const qrCodeGenerator: CodeGenerator = {
  next: () => QR_CODE_PREFIX + randomBytes(16).toString('base64url'),
};
