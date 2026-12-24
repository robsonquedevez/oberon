/** Entrega o app exportado e repassa /v1 para a API, na mesma origem. */
import { createReadStream, existsSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { extname, join, normalize } from 'node:path';

const dist = join(import.meta.dirname, '../dist');
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

createServer((request, response) => {
  const { pathname } = new URL(request.url!, 'http://localhost');
  if (pathname.startsWith('/v1/')) {
    const { method, headers, url } = request;
    const api = httpRequest({ port: 3398, path: url, method, headers }, (answer) => {
      response.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(response);
    });
    api.on('error', () => response.writeHead(502).end());
    request.pipe(api);
    return;
  }
  const asked = join(dist, normalize(decodeURIComponent(pathname)));
  const file = extname(asked) && existsSync(asked) ? asked : join(dist, 'index.html');
  response.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    // O SQLite no navegador exige uma página isolada.
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-embedder-policy': 'credentialless',
  });
  createReadStream(file).pipe(response);
}).listen(5174, 'localhost');
