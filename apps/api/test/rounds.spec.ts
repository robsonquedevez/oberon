import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './support/app.js';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
beforeEach(() => t.reset());
afterAll(() => t.close());

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

function body(guardId: string, changes: object = {}) {
  return {
    title: 'Galpão',
    guardId,
    checkpoints: [
      { name: 'Portaria', latitude: -22.7599758, longitude: -47.7007174 },
      { latitude: -22.7601, longitude: -47.7012, radiusMeters: 25 },
    ],
    schedule: { startsOn: inDays(3), startTime: '22:00', endTime: '06:00', weekdays: everyDay },
    ...changes,
  };
}

async function team() {
  const admin = await t.company('alfa');
  await t.request('POST', '/v1/users', {
    token: admin.token,
    body: { name: 'Sara', email: 'sara@alfa.com', role: 'supervisor' },
  });
  const supervisor = await t.activate('sara@alfa.com');
  const beto = await t.guard(admin, 'beto@alfa.com');
  const caio = await t.guard(admin, 'caio@alfa.com');
  return { admin, supervisor, beto, caio };
}

describe('rondas', () => {
  it('supervisor planeja e o vigilante vê tudo igual ao que foi salvo', async () => {
    const { supervisor, beto } = await team();
    const created = await t.request('POST', '/v1/rounds', {
      token: supervisor.token,
      body: body(beto.id),
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      title: 'Galpão',
      status: 'active',
      checkpoints: [
        { name: 'Portaria', latitude: -22.7599758, longitude: -47.7007174, radiusMeters: 30 },
        { name: 'Ponto 2', radiusMeters: 25 },
      ],
      schedule: { endsOn: null, weekdays: everyDay, timeZone: 'America/Sao_Paulo' },
    });
    const seen = await t.request('GET', `/v1/rounds/${created.body.id}`, { token: beto.token });
    expect(seen.body).toEqual(created.body);
  });

  it('ronda única volta do banco sem data final', async () => {
    const { supervisor, beto } = await team();
    const schedule = { startsOn: inDays(3), startTime: '08:00', endTime: '10:00' };
    const { body: round } = await t.request('POST', '/v1/rounds', {
      token: supervisor.token,
      body: body(beto.id, { schedule }),
    });
    const seen = await t.request('GET', `/v1/rounds/${round.id}`, { token: supervisor.token });
    expect(seen.body.schedule).toMatchObject({ endsOn: null, weekdays: [] });
  });

  it('exige login e respeita os perfis', async () => {
    const { beto, supervisor } = await team();
    const attempt = (token?: string) =>
      t.request('POST', '/v1/rounds', { body: body(beto.id), ...(token ? { token } : {}) });
    expect((await attempt()).status).toBe(401);
    expect((await attempt(beto.token)).status).toBe(403);
    // Supervisor não recebe rondas.
    const wrong = await t.request('POST', '/v1/rounds', {
      token: supervisor.token,
      body: body(supervisor.id),
    });
    expect(wrong.body.code).toBe('GUARD_NOT_AVAILABLE');
  });

  it('edita, cancela e filtra por situação', async () => {
    const { supervisor, beto, caio } = await team();
    const options = { token: supervisor.token };
    const { body: round } = await t.request('POST', '/v1/rounds', {
      ...options,
      body: body(beto.id),
    });
    const edited = await t.request('PATCH', `/v1/rounds/${round.id}`, {
      ...options,
      body: { title: 'Pátio', guardId: caio.id, checkpoints: [round.checkpoints[1]] },
    });
    expect(edited.body).toMatchObject({ title: 'Pátio', guardId: caio.id });
    expect(edited.body.checkpoints).toEqual([round.checkpoints[1]]);

    expect((await t.request('DELETE', `/v1/rounds/${round.id}`, options)).status).toBe(204);
    const ids = async (status: string) =>
      (await t.request('GET', `/v1/rounds?status=${status}`, options)).body.rounds.map(
        (r: { id: string }) => r.id,
      );
    expect(await ids('active')).toEqual([]);
    expect(await ids('cancelled')).toEqual([round.id]);
  });

  it('duas rondas conflitantes criadas ao mesmo tempo: só uma entra', async () => {
    const { supervisor, beto } = await team();
    const create = () =>
      t.request('POST', '/v1/rounds', { token: supervisor.token, body: body(beto.id) });
    const results = await t.whileLocked('users', 2, () => Promise.all([create(), create()]));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('empresas não alcançam as rondas umas das outras', async () => {
    const { supervisor, beto } = await team();
    const { body: round } = await t.request('POST', '/v1/rounds', {
      token: supervisor.token,
      body: body(beto.id),
    });
    const options = { token: (await t.company('beta')).token };
    const url = `/v1/rounds/${round.id}`;
    expect((await t.request('GET', url, options)).status).toBe(404);
    expect((await t.request('PATCH', url, { ...options, body: { title: 'x' } })).status).toBe(404);
    expect((await t.request('DELETE', url, options)).status).toBe(404);
    expect((await t.request('GET', '/v1/rounds', options)).body.rounds).toEqual([]);
    const foreignGuard = await t.request('POST', '/v1/rounds', { ...options, body: body(beto.id) });
    expect(foreignGuard.body.code).toBe('GUARD_NOT_AVAILABLE');
  });

  it('a agenda traz a ronda repetida, a da noite anterior e só o que é do vigilante', async () => {
    const { supervisor, beto, caio } = await team();
    const token = supervisor.token;
    await t.request('POST', '/v1/rounds', { token, body: body(beto.id) });
    const once = { startsOn: inDays(3), startTime: '08:00', endTime: '10:00' };
    await t.request('POST', '/v1/rounds', { token, body: body(caio.id, { schedule: once }) });

    const agenda = async (who: { token: string }, day: number) =>
      (await t.request('GET', `/v1/agenda?date=${inDays(day)}`, { token: who.token })).body.items;
    expect((await agenda(beto, 10)).map((i: { date: string }) => i.date)).toEqual([
      inDays(9),
      inDays(10),
    ]);
    expect(await agenda(beto, 3)).toHaveLength(1);
    expect(await agenda(supervisor, 3)).toHaveLength(2);
    expect(await agenda(caio, 4)).toEqual([]);
    expect((await t.request('GET', '/v1/agenda', { token: beto.token })).status).toBe(200);
  });

  it('recusa agenda inválida com uma mensagem útil', async () => {
    const { supervisor, beto } = await team();
    const schedule = { startsOn: inDays(3), startTime: '08:00', endTime: '08:00' };
    const response = await t.request('POST', '/v1/rounds', {
      token: supervisor.token,
      body: body(beto.id, { schedule }),
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_SCHEDULE');
  });
});
