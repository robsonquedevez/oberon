import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { contentSecurityPolicy } from './src/lib/content-security-policy.js';
import { DEFAULT_TILE_URL } from './src/lib/tile-url.js';

// No desenvolvimento, web e API ficam na mesma origem, como atrás do proxy em produção.
const proxy = { '/v1': process.env['API_URL'] ?? 'http://localhost:3333' };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname);
  const policy = contentSecurityPolicy({
    apiUrl: env['VITE_API_URL'] ?? '',
    tileUrl: env['VITE_TILE_URL'] ?? DEFAULT_TILE_URL,
  });
  return {
    plugins: [react(), addPolicy(policy)],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.spec.{ts,tsx}'],
      setupFiles: ['src/test-setup.ts'],
    },
  };
});

/** Só na versão final: em desenvolvimento, o Vite precisa de scripts embutidos na página. */
function addPolicy(content: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content },
        injectTo: 'head-prepend',
      },
    ],
  };
}
