import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASSWORD, startApp, type TestApp, WEB_ORIGIN } from './support/app.js';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
beforeEach(() => t.reset());
afterAll(() => t.close());

describe('acesso sem login', () => {
  it.each([
    ['GET', '/v1/me'],
    ['PUT', '/v1/me/password'],
    ['GET', '/v1/users'],
    ['POST', '/v1/users'],
    ['PATCH', '/v1/users/0198f3d0-0000-7000-8000-000000000000'],
    ['DELETE', '/v1/users/0198f3d0-0000-7000-8000-000000000000'],
  ] as const)('%s %s responde 401', async (method, url) => {
    expect((await t.request(method, url)).status).toBe(401);
    expect((await t.request(method, url, { token: 'a.b.c' })).status).toBe(401);
  });

  it('a verificação de saúde responde sem login', async () => {
    expect((await t.request('GET', '/health')).status).toBe(200);
  });
});

describe('falhas do app antigo que não podem voltar', () => {
  it('ninguém cria usuário sem convite de um administrador', async () => {
    const admin = await t.company('alfa');
    const guard = await t.guard(admin, 'beto@alfa.com');
    const body = { name: 'Intruso', email: 'intruso@x.com', role: 'admin' };
    expect((await t.request('POST', '/v1/users', { body })).status).toBe(401);
    expect((await t.request('POST', '/v1/users', { body, token: guard.token })).status).toBe(403);
  });

  it('não dá para escolher a empresa pelo corpo do pedido', async () => {
    const admin = await t.company('alfa');
    const response = await t.request('POST', '/v1/users', {
      token: admin.token,
      body: { name: 'X', email: 'x@x.com', role: 'guard', companyId: 'outra' },
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION');
  });

  it('convidado não entra com a senha padrão do sistema antigo', async () => {
    const admin = await t.company('alfa');
    await t.request('POST', '/v1/users', {
      token: admin.token,
      body: { name: 'Caio', email: 'caio@alfa.com', role: 'guard' },
    });
    expect((await t.signIn('caio@alfa.com', '!@#$%&*')).status).toBe(401);
  });

  it('vigilante não se promove a administrador', async () => {
    const admin = await t.company('alfa');
    const guard = await t.guard(admin, 'beto@alfa.com');
    const response = await t.request('PATCH', `/v1/users/${guard.id}`, {
      token: guard.token,
      body: { role: 'admin' },
    });
    expect(response.status).toBe(403);
  });

  it('administrador de uma empresa não alcança usuários de outra', async () => {
    const alfa = await t.company('alfa');
    const beta = await t.company('beta');
    const options = { token: alfa.token };
    const list = await t.request('GET', '/v1/users', options);
    expect(list.body.users.map((u: { email: string }) => u.email)).toEqual(['admin@alfa.com']);
    const patch = await t.request('PATCH', `/v1/users/${beta.id}`, {
      ...options,
      body: { name: 'Invadido' },
    });
    expect(patch.status).toBe(404);
    expect((await t.request('DELETE', `/v1/users/${beta.id}`, options)).status).toBe(404);
  });
});

describe('sessão', () => {
  it('no web, o token de renovação vai só em cookie HttpOnly', async () => {
    await t.company('alfa');
    const login = await t.request('POST', '/v1/sessions', {
      body: { email: 'admin@alfa.com', password: PASSWORD },
    });
    expect(login.status).toBe(200);
    expect(login.body.refreshToken).toBeUndefined();
    const cookie = login.cookies[0]!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/v1/sessions' });

    const renewed = await t.request('POST', '/v1/sessions/refresh', {
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    expect(renewed.status).toBe(200);
    expect(renewed.cookies[0]!.value).not.toBe(cookie.value);
    expect(renewed.body.refreshToken).toBeUndefined();
  });

  it('nunca devolve o hash da senha', async () => {
    const admin = await t.company('alfa');
    const responses = [
      await t.signIn(admin.email),
      await t.request('GET', '/v1/me', { token: admin.token }),
      await t.request('GET', '/v1/users', { token: admin.token }),
    ];
    expect(JSON.stringify(responses.map((r) => r.body))).not.toMatch(/argon2|password/i);
  });

  it('guarda apenas hashes no banco', async () => {
    const admin = await t.company('alfa');
    const { rows } = await t.owner.query(
      'SELECT token_hash FROM sessions UNION ALL SELECT token_hash FROM user_tokens',
    );
    const stored = rows.map((r) => r.token_hash);
    expect(stored).not.toContain(admin.refreshToken);
    expect(stored).not.toContain(t.notifier.lastTokenFor(admin.email));
    const user = await t.owner.query('SELECT password_hash FROM users');
    expect(user.rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });

  it('duas renovações simultâneas com o mesmo token não geram duas sessões', async () => {
    const admin = await t.company('alfa');
    const refresh = () =>
      t.request('POST', '/v1/sessions/refresh', { body: { refreshToken: admin.refreshToken } });
    const statuses = (await Promise.all([refresh(), refresh()])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('reusar um token antigo revoga a sessão de verdade no banco', async () => {
    const admin = await t.company('alfa');
    const refresh = (refreshToken: string) =>
      t.request('POST', '/v1/sessions/refresh', { body: { refreshToken } });
    const { body } = await refresh(admin.refreshToken);
    expect((await refresh(admin.refreshToken)).status).toBe(401);
    expect((await refresh(body.refreshToken)).status).toBe(401);
  });

  it('desativar um usuário corta o acesso na hora', async () => {
    const admin = await t.company('alfa');
    const guard = await t.guard(admin, 'beto@alfa.com');
    expect((await t.request('GET', '/v1/me', { token: guard.token })).status).toBe(200);
    const removal = await t.request('DELETE', `/v1/users/${guard.id}`, { token: admin.token });
    expect(removal.status).toBe(204);
    expect((await t.request('GET', '/v1/me', { token: guard.token })).status).toBe(401);
  });

  it('sair encerra a sessão e limpa o cookie', async () => {
    const admin = await t.company('alfa');
    const out = await t.request('DELETE', '/v1/sessions', {
      body: { refreshToken: admin.refreshToken },
    });
    expect(out.status).toBe(204);
    expect(out.cookies[0]).toMatchObject({ value: '' });
  });

  it('troca a senha e devolve uma sessão nova', async () => {
    const admin = await t.company('alfa');
    const response = await t.request('PUT', '/v1/me/password', {
      token: admin.token,
      body: { currentPassword: PASSWORD, newPassword: 'nova senha comprida', client: 'mobile' },
    });
    expect(response.status).toBe(200);
    expect((await t.signIn(admin.email)).status).toBe(401);
    expect((await t.signIn(admin.email, 'nova senha comprida')).status).toBe(200);
  });
});

describe('concorrência', () => {
  it('dois administradores não conseguem se remover ao mesmo tempo', async () => {
    const ana = await t.company('alfa');
    await t.request('POST', '/v1/users', {
      token: ana.token,
      body: { name: 'Bia', email: 'bia@alfa.com', role: 'admin' },
    });
    const bia = await t.activate('bia@alfa.com');

    // Segura os dois usuários até os dois pedidos estarem parados no banco, para forçar a disputa.
    const holder = await t.owner.connect();
    await holder.query('BEGIN');
    await holder.query('SELECT id FROM users FOR UPDATE');
    const removals = Promise.all([
      t.request('DELETE', `/v1/users/${bia.id}`, { token: ana.token }),
      t.request('DELETE', `/v1/users/${ana.id}`, { token: bia.token }),
    ]);
    await vi.waitFor(async () => {
      const { rows } = await t.owner.query(
        `SELECT count(*)::int AS waiting FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      expect(rows[0].waiting).toBe(2);
    }, 5_000);
    await holder.query('COMMIT');
    holder.release();

    expect((await removals).map((r) => r.status).sort()).toEqual([204, 409]);
    const { rows } = await t.owner.query(
      `SELECT count(*)::int AS total FROM users WHERE role = 'admin' AND status = 'active'`,
    );
    expect(rows[0].total).toBe(1);
  });

  it('dois cadastros simultâneos com o mesmo CNPJ criam uma empresa só', async () => {
    const register = (adminEmail: string) =>
      t.request('POST', '/v1/companies', {
        body: { cnpj: '11222333000181', companyName: 'Alfa', adminName: 'A', adminEmail },
      });
    const results = await Promise.all([register('a@alfa.com'), register('b@alfa.com')]);
    expect(results.map((r) => r.status).sort()).toEqual([202, 409]);
  });
});

describe('proteções HTTP', () => {
  it('recuperação de senha responde igual para e-mail conhecido e desconhecido', async () => {
    await t.company('alfa');
    const ask = (email: string) => t.request('POST', '/v1/password-resets', { body: { email } });
    const known = await ask('admin@alfa.com');
    const unknown = await ask('ninguem@alfa.com');
    expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
  });

  it('só libera CORS para o endereço do app web', async () => {
    const from = (origin: string) => t.request('GET', '/health', { headers: { origin } });
    expect((await from(WEB_ORIGIN)).headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
    expect((await from('https://mal.example')).headers['access-control-allow-origin']).not.toBe(
      'https://mal.example',
    );
  });

  it('envia cabeçalhos de segurança', async () => {
    const { headers } = await t.request('GET', '/health');
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
  });

  it('erros de formato dizem o campo e não vazam detalhes internos', async () => {
    const response = await t.request('POST', '/v1/sessions', { body: { email: 1 } });
    expect(response.status).toBe(400);
    expect(response.body.fields.map((f: { path: string }) => f.path)).toEqual([
      'email',
      'password',
    ]);
    const missing = await t.request('GET', '/v1/nada');
    expect(missing.status).toBe(404);
  });

  it('limita tentativas de login por conta', async () => {
    const limited = await startApp({ rateLimits: true });
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 25; i++) {
        statuses.push((await limited.signIn('alvo@alfa.com', 'errada errada')).status);
      }
      expect(statuses[0]).toBe(401);
      expect(statuses.at(-1)).toBe(429);
    } finally {
      await limited.close();
    }
  });
});
