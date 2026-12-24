import type { UserDto } from '@oberon/contracts';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { App } from '../app.js';

export const admin: UserDto = {
  id: 'admin-1',
  name: 'Ana Souza',
  email: 'ana@alfa.com',
  role: 'admin',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};
export const guard: UserDto = {
  ...admin,
  id: 'guard-1',
  name: 'Bruno Lima',
  email: 'bruno@alfa.com',
  role: 'guard',
};

type Answer = { status?: number; body?: unknown };
/** Chave: "MÉTODO /caminho", sem a consulta. */
export type Handlers = Record<
  string,
  (request: { body: unknown; query: URLSearchParams }) => Answer
>;

export const failure = (status: number, code: string, message: string): Answer => ({
  status,
  body: { code, message },
});
const sessionOf = (user: UserDto) => ({
  user,
  accessToken: 'token',
  accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
});

/** Abre o app inteiro com uma API de mentira. Sem `user`, ninguém está conectado. */
export function renderApp(options: { path?: string; user?: UserDto; handlers?: Handlers }) {
  const requests: { route: string; body: unknown }[] = [];
  const { user } = options;
  const handlers: Handlers = {
    'POST /v1/sessions/refresh': () =>
      user ? { body: sessionOf(user) } : failure(401, 'SESSION_EXPIRED', 'Sua sessão terminou.'),
    'POST /v1/sessions': () => ({ body: sessionOf(user ?? admin) }),
    'DELETE /v1/sessions': () => ({ status: 204 }),
    'GET /v1/agenda': () => ({ body: { items: [] } }),
    'GET /v1/executions': () => ({ body: { executions: [], nextCursor: null } }),
    'GET /v1/users': () => ({ body: { users: [admin, guard], nextCursor: null } }),
    'GET /v1/rounds': () => ({ body: { rounds: [], nextCursor: null } }),
    ...options.handlers,
  };
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    const route = `${init.method} ${url.pathname}`;
    const body: unknown = init.body ? JSON.parse(init.body as string) : undefined;
    requests.push({ route, body });
    const handler = handlers[route];
    if (!handler) throw new Error(`Rota sem resposta no teste: ${route}`);
    const answer = handler({ body, query: url.searchParams });
    const status = answer.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), { status });
  });
  vi.stubGlobal('fetch', fetch);
  render(
    <MemoryRouter initialEntries={[options.path ?? '/']}>
      <App />
    </MemoryRouter>,
  );
  return {
    user: userEvent.setup(),
    requests,
    sent: (route: string) => requests.filter((r) => r.route === route).map((r) => r.body),
  };
}
