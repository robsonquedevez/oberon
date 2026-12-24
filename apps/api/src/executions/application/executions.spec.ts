import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../identity/application/testing/in-memory.js';
import { type Role, User } from '../../identity/domain/user.js';
import { Round } from '../../rounds/domain/round.js';
import { Schedule } from '../../rounds/domain/schedule.js';
import { createExecutions } from './executions.js';
import { InMemoryExecutionStore } from './testing/in-memory.js';

const code = (value: string) => expect.objectContaining({ code: value });
const MINUTE = 60_000;
const DATE = '2026-12-24';

function person(id: string, role: Role, companyId = 'alfa') {
  return User.restore({
    id,
    companyId,
    name: id,
    email: `${id}@x.com`,
    role,
    status: 'active',
    passwordHash: 'h',
    createdAt: new Date(0),
  });
}

/** O relógio marca 9h em São Paulo, e a ronda do Beto vai das 9h às 11h. */
function setup() {
  const clock = new FakeClock(new Date('2026-12-24T12:00:00Z'));
  const store = new InMemoryExecutionStore();
  let n = 0;
  store.rounds.push(
    Round.plan({
      id: 'r1',
      companyId: 'alfa',
      title: 'Galpão',
      guardId: 'beto',
      checkpoints: [{ latitude: 10, longitude: 10 }],
      schedule: Schedule.create({
        startsOn: DATE,
        endsOn: null,
        startTime: '09:00',
        endTime: '11:00',
        weekdays: [],
        timeZone: 'America/Sao_Paulo',
      }),
      now: clock.now(),
      nextId: () => `cp${++n}`,
    }),
  );
  const executions = createExecutions({ store, clock });
  const beto = person('beto', 'guard');
  const start = (actor = beto, id = 'e1') =>
    executions.start.execute(actor, { id, roundId: 'r1', date: DATE, startedAt: clock.now() });
  const point = (minutes: number) => ({
    recordedAt: new Date(Date.parse('2026-12-24T12:00:00Z') + minutes * MINUTE),
    latitude: 10,
    longitude: 10,
    accuracyMeters: 5,
    mocked: false,
  });
  return { clock, store, executions, beto, sara: person('sara', 'supervisor'), start, point };
}

describe('executar a ronda', () => {
  it('reenviar o início devolve a mesma execução', async () => {
    const t = setup();
    const first = await t.start();
    t.clock.advance(MINUTE);
    const again = await t.start();
    expect(again.startedAt).toEqual(first.startedAt);
    expect(t.store.executions).toHaveLength(1);
  });

  it('recusa começar a mesma ocorrência por outro aparelho', async () => {
    const t = setup();
    await t.start();
    await expect(t.start(t.beto, 'e2')).rejects.toThrow(code('ALREADY_STARTED'));
  });

  it('só o vigilante designado começa, envia pontos e encerra', async () => {
    const t = setup();
    const caio = person('caio', 'guard');
    for (const other of [caio, t.sara, person('zeca', 'guard', 'beta')]) {
      await expect(t.start(other)).rejects.toThrow(code('ROUND_NOT_FOUND'));
    }
    await t.start();
    for (const other of [caio, t.sara]) {
      await expect(t.executions.record.execute(other, 'e1', [t.point(0)])).rejects.toThrow(
        code('EXECUTION_NOT_FOUND'),
      );
      await expect(t.executions.finish.execute(other, 'e1', t.clock.now())).rejects.toThrow(
        code('EXECUTION_NOT_FOUND'),
      );
    }
  });

  it('reenviar um lote não duplica o trajeto e responde igual', async () => {
    const t = setup();
    await t.start();
    t.clock.advance(5 * MINUTE);
    const batch = [t.point(1), t.point(2), t.point(-10)];
    const first = await t.executions.record.execute(t.beto, 'e1', batch);
    const again = await t.executions.record.execute(t.beto, 'e1', batch);
    expect(first).toMatchObject({ accepted: 2, ignored: 1 });
    expect(again).toMatchObject({ accepted: 2, ignored: 1 });
    expect((await t.executions.track.execute(t.sara, 'e1')).points).toHaveLength(2);
    expect(first.execution.visitedCount).toBe(1);
  });

  it('recebe o resto do trajeto depois de encerrada', async () => {
    const t = setup();
    await t.start();
    t.clock.advance(30 * MINUTE);
    await t.executions.finish.execute(t.beto, 'e1', t.clock.now());
    t.clock.advance(300 * MINUTE);
    const result = await t.executions.record.execute(t.beto, 'e1', [t.point(10)]);
    expect(result.execution.coveragePercent).toBe(100);
  });
});

describe('consultar', () => {
  const period = { from: DATE, to: DATE, guardId: null, roundId: null, limit: 10, cursor: null };

  it('vigilante vê as próprias execuções; supervisor vê todas; outra empresa, nenhuma', async () => {
    const t = setup();
    await t.start();
    const list = async (actor: User) =>
      (await t.executions.list.execute(actor, period)).executions.length;
    expect(await list(t.beto)).toBe(1);
    expect(await list(t.sara)).toBe(1);
    expect(await list(person('caio', 'guard'))).toBe(0);
    expect(await list(person('zilda', 'admin', 'beta'))).toBe(0);
    for (const other of [person('caio', 'guard'), person('zilda', 'admin', 'beta')]) {
      await expect(t.executions.track.execute(other, 'e1')).rejects.toThrow(
        code('EXECUTION_NOT_FOUND'),
      );
    }
  });

  it('relatório é só para quem gerencia rondas', async () => {
    const t = setup();
    await t.start();
    const query = { roundId: 'r1', from: DATE, to: DATE };
    const report = await t.executions.report.execute(t.sara, query);
    expect(report.summary.executed).toBe(1);
    await expect(t.executions.report.execute(t.beto, query)).rejects.toThrow(code('FORBIDDEN'));
    await expect(
      t.executions.report.execute(person('zilda', 'admin', 'beta'), query),
    ).rejects.toThrow(code('ROUND_NOT_FOUND'));
  });
});
