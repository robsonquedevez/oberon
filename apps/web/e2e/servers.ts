/**
 * Prepara o ambiente dos testes no navegador: banco novo, API compilada e uma caixa de entrada
 * que recebe os e-mails da API e os entrega em http://localhost:3399/emails?to=...
 */
import { execFileSync, spawn } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createSmtpServer } from 'node:net';
import { join } from 'node:path';
import pg from 'pg';

const DATABASE = 'oberon_e2e';
const API_USER = 'oberon_api_e2e';
const SMTP_PORT = 3397;
const API_PORT = 3398;
const INBOX_PORT = 3399;
const api = join(import.meta.dirname, '../../api/dist');
const adminUrl =
  process.env['TEST_DATABASE_ADMIN_URL'] ?? 'postgres://postgres:postgres@localhost:5432/postgres';

const ownerUrl = new URL(adminUrl);
ownerUrl.pathname = `/${DATABASE}`;
const apiUrl = new URL(ownerUrl);
apiUrl.username = API_USER;
apiUrl.password = 'teste';

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${DATABASE}`);
execFileSync('node', [join(api, 'migrate.js')], {
  env: { ...process.env, MIGRATION_DATABASE_URL: ownerUrl.toString() },
});
await admin.query(`DROP ROLE IF EXISTS ${API_USER}`);
await admin.query(`CREATE ROLE ${API_USER} LOGIN PASSWORD 'teste' IN ROLE oberon_app`);
await admin.end();

const emails: { to: string; text: string }[] = [];

createSmtpServer((socket) => {
  let to = '';
  let message: string | null = null;
  let pending = '';
  const reply = (line: string) => socket.write(`${line}\r\n`);
  reply('220 teste');
  socket.on('error', () => socket.destroy());
  socket.on('data', (chunk) => {
    pending += chunk.toString();
    const lines = pending.split('\r\n');
    pending = lines.pop()!;
    for (const line of lines) {
      if (message !== null) {
        if (line !== '.') {
          message += `${line}\n`;
          continue;
        }
        emails.push({ to, text: decodeQuotedPrintable(message) });
        message = null;
        reply('250 recebido');
      } else if (/^RCPT TO:/i.test(line)) {
        to = /<(.+)>/.exec(line)![1]!;
        reply('250 ok');
      } else if (/^DATA/i.test(line)) {
        message = '';
        reply('354 pode enviar');
      } else if (/^QUIT/i.test(line)) {
        reply('221 até mais');
        socket.end();
      } else {
        reply('250 ok');
      }
    }
  });
}).listen(SMTP_PORT, 'localhost');

const decodeQuotedPrintable = (text: string) =>
  text
    .replace(/=\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

const server = spawn('node', [join(api, 'main.js')], {
  stdio: 'inherit',
  env: {
    PATH: process.env['PATH'],
    NODE_ENV: 'development',
    PORT: String(API_PORT),
    DATABASE_URL: apiUrl.toString(),
    JWT_SECRET: 'segredo-usado-so-nos-testes-no-navegador',
    WEB_ORIGIN: 'http://localhost:5173',
    SMTP_URL: `smtp://localhost:${SMTP_PORT}`,
    MAIL_FROM: 'Oberon <teste@oberon.local>',
  },
});
server.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill());

createHttpServer((request, response) => {
  const url = new URL(request.url!, 'http://localhost');
  if (url.pathname === '/ready') {
    fetch(`http://localhost:${API_PORT}/health`).then(
      (health) => response.writeHead(health.status).end(),
      () => response.writeHead(503).end(),
    );
    return;
  }
  const to = url.searchParams.get('to');
  response.end(JSON.stringify(emails.filter((email) => email.to === to)));
}).listen(INBOX_PORT, 'localhost');
