import { ApiError } from '@oberon/client';
import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';
import { describe, expect, it } from 'vitest';
import { at, item, setup } from '../testing/fixture';
import { Today, type TodaySource } from './today';

async function withToday() {
  const t = await setup();
  const server = {
    online: true,
    status: 0,
    agenda: { '2026-12-24': [item], '2026-12-25': [] } as Record<string, AgendaItemDto[]>,
    executions: [] as ExecutionDto[],
  };
  const answer = async <T>(value: T) => {
    if (!server.online) throw new ApiError(server.status, 'OFFLINE', 'Sem conexão');
    return value;
  };
  const source: TodaySource = {
    agenda: (date) => answer(server.agenda[date] ?? []),
    executions: () => answer(server.executions),
  };
  const today = new Today(source, t.journal, () => '2026-12-24');
  return { ...t, server, today, load: (minutes = 0) => today.load('beto', at(minutes)) };
}

describe('Today', () => {
  it('mostra as rondas do dia, com a situação de cada uma', async () => {
    const t = await withToday();
    expect(await t.load()).toMatchObject({
      offline: false,
      rows: [{ status: 'scheduled', local: null, item: { round: { title: 'Galpão' } } }],
    });
  });

  it('sem internet, mostra o que já tinha recebido', async () => {
    const t = await withToday();
    await t.load();
    t.server.online = false;
    expect(await t.load()).toMatchObject({ offline: true, rows: [{ status: 'scheduled' }] });
  });

  it('já deixa guardadas as rondas do dia seguinte', async () => {
    const t = await withToday();
    t.server.agenda['2026-12-25'] = [{ ...item, date: '2026-12-25' }];
    await t.load();
    t.server.online = false;
    const tomorrow = new Today(
      { agenda: () => Promise.reject(new ApiError(0, 'OFFLINE', '')), executions: async () => [] },
      t.journal,
      () => '2026-12-25',
    );
    const { rows } = await tomorrow.load('beto', at(0));
    expect(rows.map((r) => r.item.date)).toEqual(['2026-12-25']);
  });

  it('sem internet e sem nada guardado, informa o erro', async () => {
    const t = await withToday();
    t.server.online = false;
    await expect(t.load()).rejects.toThrow('Sem conexão');
  });

  it('um erro que não é de conexão também aparece, em vez de mostrar dados antigos', async () => {
    const t = await withToday();
    await t.load();
    t.server.online = false;
    t.server.status = 403;
    await expect(t.load()).rejects.toThrow();
  });

  it('não mostra a um vigilante as rondas guardadas de outro', async () => {
    const t = await withToday();
    await t.load();
    t.server.online = false;
    await expect(t.today.load('caio', at(0))).rejects.toThrow();
  });

  it('o que está gravado no celular vale mais do que o servidor ainda não sabe', async () => {
    const t = await withToday();
    await t.begin();
    expect((await t.load(10)).rows[0]).toMatchObject({
      status: 'in_progress',
      local: { id: 'e1' },
    });
    await t.journal.finish('e1', at(30));
    expect((await t.load(40)).rows[0]).toMatchObject({ status: 'finished' });
  });

  it('uma ronda recusada volta à situação do servidor, com o motivo', async () => {
    const t = await withToday();
    await t.begin();
    await t.journal.refuse('e1', 'A ronda foi desativada.');
    expect((await t.load(10)).rows[0]).toMatchObject({
      status: 'scheduled',
      local: { refusal: 'A ronda foi desativada.' },
    });
  });

  it('para de esperar uma ronda que ninguém encerrou', async () => {
    const t = await withToday();
    await t.begin();
    await t.load(120 + 4 * 60 + 1);
    expect(await t.journal.active()).toBeNull();
    expect((await t.load(361)).rows[0]).toMatchObject({ status: 'unfinished' });
    expect(await t.synchronizer.run('beto')).toBe('done');
    expect(t.api.steps()).toEqual(['start']);
    expect(await t.journal.pending('beto')).toEqual([]);
  });
});
