import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** Telas e envio do app em um navegador, com a API de verdade. GPS em segundo plano, só no celular. */
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results/output',
  timeout: 90_000,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:5174',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${join(import.meta.dirname, '../test-results/camera.y4m')}`,
      ],
    },
  },
  webServer: [
    {
      command: 'node --experimental-strip-types ../../web/e2e/servers.ts',
      url: 'http://localhost:3399/ready',
      stderr: 'pipe',
    },
    {
      command: 'node --experimental-strip-types server.ts',
      url: 'http://localhost:5174',
    },
  ],
});
