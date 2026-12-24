import { defineConfig } from 'vitest/config';

// Testa o núcleo, que não depende do React Native.
export default defineConfig({ test: { include: ['src/core/**/*.spec.ts'] } });
