import { defineConfig, devices } from '@playwright/test';

/** Usa o web e a API já compilados (`pnpm build`), com um Postgres de verdade. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:5173',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node --experimental-strip-types e2e/servers.ts',
      url: 'http://localhost:3399/ready',
      stderr: 'pipe',
    },
    {
      command: 'pnpm preview',
      env: { API_URL: 'http://localhost:3398' },
      url: 'http://localhost:5173',
    },
  ],
});
