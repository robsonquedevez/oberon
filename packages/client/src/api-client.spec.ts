import type { SessionDto } from '@oberon/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError, type RefreshTokenStore } from './api-client.js';

const user = {
  id: 'u1',
  name: 'Ana',
  email: 'ana@alfa.com',
  role: 'admin',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
} as const;
const session = (accessToken: string): SessionDto => ({
  user,
  accessToken,
  accessTokenExpiresAt: '2026-01-01T00:10:00.000Z',
});
const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status });
const expired = () => json(401, { code: 'UNAUTHENTICATED', message: 'Entre de novo.' });

const cookie: RefreshTokenStore = {
  client: 'web',
  read: async () => null,
  write: async () => {},
  exclusively: (work) => work(),
};

/** Servidor de mentira: aceita só o token atual e troca de token a cada renovação. */
function setup(refreshToken: RefreshTokenStore = cookie) {
  let valid = 'token-1';
  let renewals = 0;
  let nextRefreshToken: string | undefined;
  let renewalResponse: (() => Response) | null = null;
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/v1/sessions') && init.method === 'POST') return json(200, session(valid));
    if (url.endsWith('/v1/sessions/refresh')) {
      renewals++;
      if (renewalResponse) return renewalResponse();
      valid = `token-${renewals + 1}`;
      return json(200, { ...session(valid), refreshToken: nextRefreshToken });
    }
    if (url.endsWith('/v1/sessions') && init.method === 'DELETE') return json(204, null);
    const { authorization } = init.headers as Record<string, string>;
    return authorization === `Bearer ${valid}` ? json(200, { ok: true }) : expired();
  });
  const onSignedOut = vi.fn();
  const client = new ApiClient({
    fetch: fetch as unknown as typeof globalThis.fetch,
    onSignedOut,
    refreshToken,
  });
  return {
    client,
    fetch,
    onSignedOut,
    renewals: () => renewals,
    renewsWith: (token: string) => (nextRefreshToken = token),
    expireToken: () => (valid = 'outro'),
    answerRenewalWith: (response: () => Response) => (renewalResponse = response),
  };
}

const credentials = { email: 'ana@alfa.com', password: 'x' };

describe('ApiClient', () => {
  it('envia o token depois do login', async () => {
    const t = setup();
    expect((await t.client.signIn(credentials)).name).toBe('Ana');
    expect(await t.client.get('/v1/me')).toEqual({ ok: true });
  });

  it('quando o token vence, renova e repete o pedido sem o usuário perceber', async () => {
    const t = setup();
    await t.client.signIn(credentials);
    t.expireToken();
    expect(await t.client.get('/v1/me')).toEqual({ ok: true });
    expect(t.onSignedOut).not.toHaveBeenCalled();
  });

  it('vários pedidos com token vencido fazem uma única renovação', async () => {
    const t = setup();
    await t.client.signIn(credentials);
    t.expireToken();
    await Promise.all([t.client.get('/v1/a'), t.client.get('/v1/b'), t.client.get('/v1/c')]);
    expect(t.renewals()).toBe(1);
  });

  it('sessão encerrada avisa o app uma vez e repassa o erro', async () => {
    const t = setup();
    await t.client.signIn(credentials);
    t.expireToken();
    t.answerRenewalWith(() => json(401, { code: 'SESSION_EXPIRED', message: 'Terminou.' }));
    await expect(t.client.get('/v1/me')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(t.onSignedOut).toHaveBeenCalledOnce();
  });

  it('falha passageira na renovação não derruba a sessão', async () => {
    const t = setup();
    await t.client.signIn(credentials);
    t.expireToken();
    t.answerRenewalWith(() => json(503, null));
    await expect(t.client.get('/v1/me')).rejects.toBeInstanceOf(ApiError);
    expect(t.onSignedOut).not.toHaveBeenCalled();
  });

  it('ao abrir o app, retoma a sessão pelo cookie ou informa que não há nenhuma', async () => {
    const t = setup();
    expect((await t.client.resume())?.name).toBe('Ana');
    t.answerRenewalWith(() => json(401, { code: 'SESSION_EXPIRED', message: 'Terminou.' }));
    expect(await t.client.resume()).toBeNull();
  });

  it('senha errada no login não tenta renovar', async () => {
    const t = setup();
    t.fetch.mockResolvedValueOnce(json(401, { code: 'INVALID_CREDENTIALS', message: 'Não.' }));
    await expect(t.client.signIn(credentials)).rejects.toMatchObject({ message: 'Não.' });
    expect(t.renewals()).toBe(0);
  });

  it('sem conexão, explica em português', async () => {
    const t = setup();
    t.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(t.client.get('/v1/me')).rejects.toMatchObject({
      code: 'OFFLINE',
      message: expect.stringContaining('conexão'),
    });
  });

  it('servidor que não responde conta como falta de conexão', async () => {
    const fetch = (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('abortado'))),
      );
    const client = new ApiClient({
      fetch,
      refreshToken: cookie,
      timeoutMs: 5,
      onSignedOut: () => {},
    });
    await expect(client.get('/v1/me')).rejects.toMatchObject({ code: 'OFFLINE' });
  });

  describe('no celular', () => {
    function phone() {
      const saved: (string | null)[] = ['salvo-1'];
      const store: RefreshTokenStore = {
        ...cookie,
        client: 'mobile',
        read: async () => saved.at(-1)!,
        write: async (token) => void saved.push(token),
      };
      const t = setup(store);
      const bodyOf = (path: string, method: string) => {
        const call = t.fetch.mock.calls.findLast(
          ([url, init]) => url.endsWith(path) && init.method === method,
        );
        return JSON.parse(call![1].body as string) as unknown;
      };
      return { ...t, saved, bodyOf };
    }

    it('envia o token guardado e guarda o novo', async () => {
      const t = phone();
      t.renewsWith('salvo-2');
      await t.client.resume();
      expect(t.bodyOf('/refresh', 'POST')).toEqual({ refreshToken: 'salvo-1' });
      expect(t.saved.at(-1)).toBe('salvo-2');
    });

    it('sair avisa o servidor e apaga o token', async () => {
      const t = phone();
      await t.client.signOut();
      expect(t.bodyOf('/v1/sessions', 'DELETE')).toEqual({ refreshToken: 'salvo-1' });
      expect(t.saved.at(-1)).toBeNull();
    });
  });
});
