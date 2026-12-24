import type { UserDto } from '@oberon/contracts';
import { describe, expect, it, vi } from 'vitest';
import { Session, type Vault } from './session';

const beto = { id: 'beto', name: 'Beto', role: 'guard' } as UserDto;

function setup(stored: Record<string, string> = {}) {
  const values = new Map(Object.entries(stored));
  const vault: Vault = {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => void (value === null ? values.delete(key) : values.set(key, value)),
  };
  const server = { online: true, revoked: false };
  const fetch = vi.fn(async (input: unknown) => {
    if (!server.online) throw new TypeError('Network request failed');
    if (server.revoked)
      return Response.json(
        { code: 'UNAUTHENTICATED', message: 'Sessão encerrada.' },
        { status: 401 },
      );
    if (
      (input as string).endsWith('/v1/sessions') &&
      fetch.mock.lastCall![1]?.method === 'DELETE'
    ) {
      return new Response(null, { status: 204 });
    }
    return Response.json({ accessToken: 'a', refreshToken: 'novo', user: beto });
  }) as unknown as ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
  const session = new Session({ vault, baseUrl: 'https://api', fetch });
  return { session, values, server, fetch };
}

const signedIn = { refreshToken: 'antigo', user: JSON.stringify(beto) };

describe('Session', () => {
  it('sem nada guardado, pede para entrar', async () => {
    const { session, fetch } = setup();
    await session.open();
    expect(session.state).toEqual({ status: 'signed-out', expired: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('ao entrar, guarda o token e quem é a pessoa', async () => {
    const { session, values } = setup();
    await session.signIn({ email: 'b@x.com', password: 'senha' });
    expect(session.state).toEqual({ status: 'signed-in', user: beto });
    expect(values.get('refreshToken')).toBe('novo');
    expect(JSON.parse(values.get('user')!)).toEqual(beto);
  });

  it('abre sem internet com a pessoa que já tinha entrado', async () => {
    const { session, server, values } = setup(signedIn);
    server.online = false;
    await session.open();
    expect(session.state).toEqual({ status: 'signed-in', user: beto });
    expect(values.get('refreshToken')).toBe('antigo');
  });

  it('sessão encerrada pelo servidor pede para entrar de novo e apaga o token', async () => {
    const { session, server, values } = setup(signedIn);
    server.revoked = true;
    await session.open();
    await session.checked;
    expect(session.state).toEqual({ status: 'signed-out', expired: true });
    expect(values.size).toBe(0);
  });

  it('sai mesmo sem internet', async () => {
    const { session, server, values } = setup(signedIn);
    server.online = false;
    await session.open();
    await session.signOut();
    expect(session.state).toEqual({ status: 'signed-out', expired: false });
    expect(values.size).toBe(0);
  });

  it('avisa as telas a cada mudança', async () => {
    const { session } = setup();
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    await session.open();
    expect(listener).toHaveBeenCalledOnce();
    stop();
    await session.signIn({ email: 'b@x.com', password: 'senha' });
    expect(listener).toHaveBeenCalledOnce();
  });
});
