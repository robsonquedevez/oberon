import { describe, expect, it } from 'vitest';
import { FakeClock, SequentialIds } from '../../identity/application/testing/in-memory.js';
import { type Role, User } from '../../identity/domain/user.js';
import type { CreateRoundInput } from './manage-rounds.js';
import { createRounds } from './rounds.js';
import { InMemoryRoundStore } from './testing/in-memory.js';

const code = (value: string) => expect.objectContaining({ code: value });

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

/** O relógio começa em 24/12/2026, quinta-feira, às 9h em São Paulo. */
function setup() {
  const store = new InMemoryRoundStore();
  store.assignable.set('beto', 'alfa').set('caio', 'alfa').set('zeca', 'beta');
  const clock = new FakeClock();
  let issued = 0;
  const codes = { next: () => `qr-${++issued}` };
  const rounds = createRounds({ store, clock, ids: new SequentialIds(), codes });
  const supervisor = person('sara', 'supervisor');
  const guard = person('beto', 'guard');

  const input = (changes: Partial<CreateRoundInput> = {}): CreateRoundInput => ({
    title: 'Galpão',
    guardId: 'beto',
    checkpoints: [{ latitude: -22.76, longitude: -47.7 }],
    schedule: {
      startsOn: '2026-12-24',
      endsOn: null,
      startTime: '14:00',
      endTime: '16:00',
      weekdays: [],
      timeZone: 'America/Sao_Paulo',
    },
    ...changes,
  });
  const daily = { ...input().schedule, weekdays: [0, 1, 2, 3, 4, 5, 6] };
  return { store, clock, rounds, supervisor, guard, input, daily };
}

describe('planejar ronda', () => {
  it('supervisor cria a ronda na própria empresa, e a ação fica registrada', async () => {
    const t = setup();
    const round = await t.rounds.create.execute(t.supervisor, t.input());
    expect(round).toMatchObject({ companyId: 'alfa', guardId: 'beto', status: 'active' });
    expect(t.store.audit).toMatchObject([
      { action: 'round.created', actorId: 'sara', targetId: round.id },
    ]);
  });

  it('vigilante não cria, não edita e não cancela', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    for (const attempt of [
      t.rounds.create.execute(t.guard, t.input()),
      t.rounds.update.execute(t.guard, id, { title: 'x' }),
      t.rounds.cancel.execute(t.guard, id),
    ]) {
      await expect(attempt).rejects.toThrow(code('FORBIDDEN'));
    }
  });

  it('só aceita vigilante disponível da própria empresa', async () => {
    const t = setup();
    for (const guardId of ['zeca', 'ninguem']) {
      await expect(t.rounds.create.execute(t.supervisor, t.input({ guardId }))).rejects.toThrow(
        code('GUARD_NOT_AVAILABLE'),
      );
    }
  });

  it('recusa horário em conflito para o mesmo vigilante e diz com qual ronda', async () => {
    const t = setup();
    await t.rounds.create.execute(t.supervisor, t.input());
    const clash = t.input({ title: 'Outra', schedule: t.daily });
    await expect(t.rounds.create.execute(t.supervisor, clash)).rejects.toThrow(/Galpão/);
    await t.rounds.create.execute(t.supervisor, { ...clash, guardId: 'caio' });
  });

  it('uma ronda cancelada libera o horário', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    await t.rounds.cancel.execute(t.supervisor, id);
    await t.rounds.create.execute(t.supervisor, t.input());
  });
});

describe('editar ronda', () => {
  it('não conflita com ela mesma', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    const schedule = { ...t.input().schedule, endTime: '17:00' };
    const updated = await t.rounds.update.execute(t.supervisor, id, { schedule });
    expect(updated.schedule.props.endTime).toBe('17:00');
  });

  it('confere o conflito ao passar para outro vigilante', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    await t.rounds.create.execute(t.supervisor, t.input({ guardId: 'caio' }));
    await expect(t.rounds.update.execute(t.supervisor, id, { guardId: 'caio' })).rejects.toThrow(
      code('ROUND_CONFLICT'),
    );
  });

  it('muda só o título mesmo se o vigilante já foi desativado', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    t.store.assignable.delete('beto');
    expect(await t.rounds.update.execute(t.supervisor, id, { title: 'Pátio' })).toMatchObject({
      title: 'Pátio',
    });
  });

  it('cancelar de novo não é erro nem gera outro registro', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    await t.rounds.cancel.execute(t.supervisor, id);
    await t.rounds.cancel.execute(t.supervisor, id);
    expect(t.store.audit.filter((a) => a.action === 'round.cancelled')).toHaveLength(1);
  });
});

describe('consultar rondas', () => {
  it('vigilante vê só as dele, mesmo pedindo as de outro', async () => {
    const t = setup();
    const own = await t.rounds.create.execute(t.supervisor, t.input());
    const other = await t.rounds.create.execute(t.supervisor, t.input({ guardId: 'caio' }));

    const page = { status: 'active' as const, limit: 10, cursor: null };
    const list = await t.rounds.list.execute(t.guard, { ...page, guardId: 'caio' });
    expect(list.rounds.map((r) => r.id)).toEqual([own.id]);
    expect((await t.rounds.get.execute(t.guard, own.id)).id).toBe(own.id);
    await expect(t.rounds.get.execute(t.guard, other.id)).rejects.toThrow(code('ROUND_NOT_FOUND'));

    const all = await t.rounds.list.execute(t.supervisor, { ...page, guardId: null });
    expect(all.rounds).toHaveLength(2);
  });

  it('ronda de outra empresa parece não existir', async () => {
    const t = setup();
    const { id } = await t.rounds.create.execute(t.supervisor, t.input());
    const outsider = person('zilda', 'admin', 'beta');
    await expect(t.rounds.get.execute(outsider, id)).rejects.toThrow(code('ROUND_NOT_FOUND'));
    await expect(t.rounds.cancel.execute(outsider, id)).rejects.toThrow(code('ROUND_NOT_FOUND'));
  });
});

describe('agenda do dia', () => {
  it('mostra a ronda repetida em todos os dias, e não só no primeiro', async () => {
    const t = setup();
    await t.rounds.create.execute(t.supervisor, t.input({ schedule: t.daily }));
    t.clock.advance(5 * 24 * 60 * 60 * 1000);
    const agenda = await t.rounds.agenda.execute(t.guard, { date: null, guardId: null });
    expect(agenda.map((i) => i.occurrence.date)).toEqual(['2026-12-29']);
  });

  it('usa o dia local da ronda, não o dia em UTC', async () => {
    const t = setup();
    await t.rounds.create.execute(t.supervisor, t.input());
    t.clock.advance(14 * 60 * 60 * 1000); // 23h em São Paulo, já dia 25 em UTC
    const agenda = await t.rounds.agenda.execute(t.guard, { date: null, guardId: null });
    expect(agenda).toHaveLength(1);
  });

  it('ordena por horário e aceita outra data', async () => {
    const t = setup();
    const morning = { ...t.daily, startsOn: '2026-12-25', startTime: '06:00', endTime: '07:00' };
    await t.rounds.create.execute(t.supervisor, t.input({ schedule: t.daily }));
    await t.rounds.create.execute(
      t.supervisor,
      t.input({ title: 'Manhã', guardId: 'caio', schedule: morning }),
    );
    const agenda = await t.rounds.agenda.execute(t.supervisor, {
      date: '2026-12-26',
      guardId: null,
    });
    expect(agenda.map((i) => i.round.title)).toEqual(['Manhã', 'Galpão']);
  });
});

describe('QR code dos pontos', () => {
  async function planned() {
    const t = setup();
    const round = await t.rounds.create.execute(t.supervisor, t.input());
    const checkpointId = round.checkpoints[0]!.id;
    const issue = (actor = t.supervisor, id = checkpointId) =>
      t.rounds.issueCode.execute(actor, round.id, id);
    const list = (actor = t.supervisor) => t.rounds.listCodes.execute(actor, round.id);
    return { ...t, round, checkpointId, issue, list };
  }

  it('gera um código para o ponto e o mostra de novo depois', async () => {
    const t = await planned();
    expect(await t.list()).toEqual([]);
    const code = await t.issue();
    expect(code).toMatchObject({ checkpointId: t.checkpointId, code: 'qr-1' });
    expect(await t.list()).toEqual([code]);
    expect(t.store.audit.map((a) => a.action)).toContain('checkpoint_code.issued');
  });

  it('gerar de novo substitui o código anterior', async () => {
    const t = await planned();
    await t.issue();
    await t.issue();
    expect((await t.list()).map((c) => c.code)).toEqual(['qr-2']);
  });

  it('o vigilante não vê nem gera códigos, e outra empresa não encontra a ronda', async () => {
    const t = await planned();
    await expect(t.issue(t.guard)).rejects.toThrow(code('FORBIDDEN'));
    await expect(t.list(t.guard)).rejects.toThrow(code('FORBIDDEN'));
    const outsider = person('zilda', 'admin', 'beta');
    await expect(t.issue(outsider)).rejects.toThrow(code('ROUND_NOT_FOUND'));
    await expect(t.list(outsider)).rejects.toThrow(code('ROUND_NOT_FOUND'));
  });

  it('recusa ponto de outra ronda, ronda cancelada e código de ponto removido', async () => {
    const t = await planned();
    await expect(t.issue(t.supervisor, 'outro')).rejects.toThrow(code('CHECKPOINT_NOT_FOUND'));
    await t.issue();
    await t.rounds.update.execute(t.supervisor, t.round.id, {
      checkpoints: [{ latitude: 1, longitude: 1 }],
    });
    expect(await t.list()).toEqual([]);
    await t.rounds.cancel.execute(t.supervisor, t.round.id);
    await expect(t.issue()).rejects.toThrow(code('ROUND_CANCELLED'));
  });
});
