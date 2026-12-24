import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './support/app.js';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
beforeEach(() => t.reset());
afterAll(() => t.close());

const MINUTE = 60_000;
const gate = { latitude: -22.76, longitude: -47.7 };
const yard = { latitude: -22.762, longitude: -47.7 };

/**
 * Ronda em UTC que começou há uma hora. Como a API só aceita planejar no futuro,
 * a agenda é adiantada direto no banco.
 */
async function ongoing() {
  const admin = await t.company('alfa');
  const beto = await t.guard(admin, 'beto@alfa.com');
  const start = new Date(Math.floor(Date.now() / MINUTE) * MINUTE - 60 * MINUTE);
  const clock = (d: Date) => d.toISOString().slice(11, 16);
  const day = (offset: number) =>
    new Date(start.getTime() + offset * 1440 * MINUTE).toISOString().slice(0, 10);
  const { body: round } = await t.request('POST', '/v1/rounds', {
    token: admin.token,
    body: {
      title: 'Galpão',
      guardId: beto.id,
      checkpoints: [gate, yard],
      schedule: {
        startsOn: day(2),
        startTime: clock(start),
        endTime: clock(new Date(start.getTime() + 180 * MINUTE)),
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        timeZone: 'UTC',
      },
    },
  });
  await t.owner.query('UPDATE rounds SET starts_on = $1 WHERE id = $2', [day(-3), round.id]);

  const at = (minutes: number) => new Date(start.getTime() + minutes * MINUTE).toISOString();
  const point = (minutes: number, position = gate) => ({
    recordedAt: at(minutes),
    ...position,
    accuracyMeters: 6,
  });
  const id = randomUUID();
  const begin = (executionId = id) =>
    t.request('PUT', `/v1/executions/${executionId}`, {
      token: beto.token,
      body: { roundId: round.id, date: day(0), startedAt: at(0) },
    });
  const send = (points: object[], token = beto.token) =>
    t.request('POST', `/v1/executions/${id}/points`, { token, body: { points } });
  return { admin, beto, round, id, day, at, point, begin, send };
}

describe('execução da ronda', () => {
  it('do início ao relatório', async () => {
    const r = await ongoing();
    expect((await r.begin()).body).toMatchObject({
      status: 'in_progress',
      coveragePercent: 0,
      timeZone: 'UTC',
    });

    const sent = await r.send([r.point(5), r.point(6, yard), r.point(-9)]);
    expect(sent.body).toMatchObject({ accepted: 2, ignored: 1 });

    const finished = await t.request('POST', `/v1/executions/${r.id}/finish`, {
      token: r.beto.token,
      body: { finishedAt: r.at(30) },
    });
    expect(finished.body).toMatchObject({
      status: 'finished',
      durationSeconds: 1800,
      coveragePercent: 100,
    });
    expect(finished.body.checkpoints.map((c: { visitedAt: string }) => c.visitedAt)).toEqual([
      r.at(5),
      r.at(6),
    ]);

    const report = await t.request(
      'GET',
      `/v1/rounds/${r.round.id}/report?from=${r.day(-3)}&to=${r.day(1)}`,
      { token: r.admin.token },
    );
    expect(report.body.occurrences.map((o: { status: string }) => o.status)).toEqual([
      'missed',
      'missed',
      'missed',
      'finished',
      'pending',
    ]);
    expect(report.body.summary).toEqual({
      planned: 5,
      executed: 1,
      missed: 3,
      averageCoveragePercent: 100,
    });
  });

  it('reenviar início e pontos ao mesmo tempo não duplica nada', async () => {
    const r = await ongoing();
    const starts = await Promise.all([r.begin(), r.begin(), r.begin()]);
    expect(starts.map((s) => s.status)).toEqual([200, 200, 200]);

    const batch = [r.point(1), r.point(2)];
    await Promise.all([r.send(batch), r.send(batch)]);
    const track = await t.request('GET', `/v1/executions/${r.id}/track`, { token: r.admin.token });
    expect(track.body.points.map((p: { recordedAt: string }) => p.recordedAt)).toEqual([
      r.at(1),
      r.at(2),
    ]);
  });

  it('dois lotes simultâneos não apagam a visita um do outro', async () => {
    const r = await ongoing();
    await r.begin();
    await t.whileLocked('executions', 2, () =>
      Promise.all([r.send([r.point(1)]), r.send([r.point(2, yard)])]),
    );
    const { body } = await t.request('GET', `/v1/executions/${r.id}/track`, {
      token: r.admin.token,
    });
    expect(body.execution.visitedCount).toBe(2);
  });

  it('a mesma ronda não começa em dois aparelhos', async () => {
    const r = await ongoing();
    const results = await Promise.all([r.begin(randomUUID()), r.begin(randomUUID())]);
    expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
  });

  it('aceita um lote cheio e recusa um maior', async () => {
    const r = await ongoing();
    await r.begin();
    const batch = Array.from({ length: 301 }, (_, i) => ({
      ...r.point(i / 10),
      latitude: -22.12345678901234,
      mocked: false,
    }));
    expect((await r.send(batch.slice(0, 300))).body.accepted).toBe(300);
    expect((await r.send(batch)).status).toBe(400);
  });

  it('protege os trajetos entre perfis e empresas', async () => {
    const r = await ongoing();
    await r.begin();
    const caio = await t.guard(r.admin, 'caio@alfa.com');
    const outsider = await t.company('beta');
    const report = `/v1/rounds/${r.round.id}/report?from=${r.day(0)}&to=${r.day(0)}`;
    const track = `/v1/executions/${r.id}/track`;

    for (const { token } of [caio, outsider]) {
      expect((await t.request('GET', track, { token })).status).toBe(404);
      expect((await r.send([r.point(1)], token)).status).toBe(404);
    }
    expect((await t.request('GET', report, { token: r.beto.token })).status).toBe(403);
    expect((await t.request('GET', report, { token: outsider.token })).status).toBe(404);
    expect((await t.request('GET', track)).status).toBe(401);

    const list = `/v1/executions?from=${r.day(0)}&to=${r.day(0)}`;
    expect((await t.request('GET', list, { token: r.beto.token })).body.executions).toHaveLength(1);
    expect((await t.request('GET', list, { token: outsider.token })).body.executions).toEqual([]);
  });
});

describe('confirmação por QR code', () => {
  async function withCode() {
    const r = await ongoing();
    await r.begin();
    const checkpoint = r.round.checkpoints[1];
    const issue = async () => {
      const path = `/v1/rounds/${r.round.id}/checkpoints/${checkpoint.id}/qr-code`;
      const { status, body } = await t.request('POST', path, { token: r.admin.token });
      expect(status).toBe(201);
      return body.code as string;
    };
    const scan = (code: string, token = r.beto.token, minutes = 5) =>
      t.request('POST', `/v1/executions/${r.id}/manual-visits`, {
        token,
        body: { code, visitedAt: r.at(minutes) },
      });
    return { ...r, issue, scan };
  }

  it('o vigilante lê o código e a visita aparece como manual no relatório', async () => {
    const r = await withCode();
    const code = await r.issue();
    const scanned = await r.scan(code);
    expect(scanned.status).toBe(200);
    expect(scanned.body).toMatchObject({ visitedCount: 1, manualCount: 1 });
    expect(scanned.body.checkpoints[1]).toMatchObject({
      visitMethod: 'manual',
      visitedAt: r.at(5),
    });

    await r.send([r.point(6)]);
    const report = await t.request(
      'GET',
      `/v1/rounds/${r.round.id}/report?from=${r.day(0)}&to=${r.day(0)}`,
      { token: r.admin.token },
    );
    expect(report.body.occurrences[0].execution).toMatchObject({ visitedCount: 2, manualCount: 1 });
  });

  it('só vale o código atual, da própria empresa e na própria execução', async () => {
    const r = await withCode();
    const old = await r.issue();
    const current = await r.issue();
    expect((await r.scan(old)).body.code).toBe('UNKNOWN_QR_CODE');

    const caio = await t.guard(r.admin, 'caio@alfa.com');
    expect((await r.scan(current, caio.token)).status).toBe(404);
    expect((await r.scan(current, (await t.company('beta')).token)).status).toBe(404);
    expect((await r.scan(current)).status).toBe(200);
  });

  it('o vigilante não recebe os códigos pela API', async () => {
    const r = await withCode();
    const code = await r.issue();
    const codes = `/v1/rounds/${r.round.id}/qr-codes`;
    expect((await t.request('GET', codes, { token: r.beto.token })).status).toBe(403);
    expect((await t.request('GET', codes, { token: r.admin.token })).body.codes).toMatchObject([
      { code },
    ]);
    for (const path of [`/v1/rounds/${r.round.id}`, '/v1/agenda', `/v1/executions/${r.id}/track`]) {
      const { body } = await t.request('GET', path, { token: r.beto.token });
      expect(JSON.stringify(body)).not.toContain(code);
    }
  });

  it('uma leitura e um lote de GPS simultâneos não se apagam', async () => {
    const r = await withCode();
    const code = await r.issue();
    await t.whileLocked('executions', 2, () => Promise.all([r.scan(code), r.send([r.point(1)])]));
    const { body } = await t.request('GET', `/v1/executions/${r.id}/track`, {
      token: r.admin.token,
    });
    expect(body.execution.visitedCount).toBe(2);
  });
});

describe('prazo dos trajetos', () => {
  it('apaga os pontos de GPS com mais de 90 dias e mantém a execução', async () => {
    const r = await ongoing();
    await r.begin();
    await r.send([r.point(1), r.point(2), r.point(3)]);
    const age = (minutes: number, days: number) =>
      t.owner.query(
        `UPDATE track_points SET recorded_at = now() - make_interval(days => $2) WHERE recorded_at = $1`,
        [r.at(minutes), days],
      );
    await age(1, 91);
    await age(2, 89);

    expect(await t.purgeTracks()).toBe(1);

    const { body } = await t.request('GET', `/v1/executions/${r.id}/track`, {
      token: r.admin.token,
    });
    expect(body.points).toHaveLength(2);
    expect(body.execution.visitedCount).toBe(1);
  });
});
