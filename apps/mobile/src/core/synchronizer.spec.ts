import { describe, expect, it, vi } from 'vitest';
import { at, reading, setup } from '../testing/fixture';
import { Recorder } from './recorder';

async function withRound(points = 3) {
  const t = await setup();
  await t.begin();
  const recorder = new Recorder(t.journal);
  const readings = Array.from({ length: points }, (_, i) => reading(1 + i / 4));
  await recorder.record(readings, at(110));
  const sync = () => t.synchronizer.run('beto');
  const pending = async () => (await t.journal.points('e1', 1000)).length;
  return { ...t, recorder, sync, pending };
}

describe('Synchronizer', () => {
  it('envia início, trajeto, leituras e fim, nessa ordem, e limpa o que já foi', async () => {
    const t = await withRound();
    await t.journal.addScan('e1', 'oberon:x', at(3));
    await t.journal.finish('e1', at(40));
    expect(await t.sync()).toBe('done');
    expect(t.api.steps()).toEqual(['start', 'points', 'scan', 'finish']);
    expect(await t.pending()).toBe(0);
    expect(await t.sync()).toBe('done');
    expect(t.api.steps()).toHaveLength(4);
  });

  it('sem internet, guarda tudo e envia depois', async () => {
    const t = await withRound();
    t.api.fail('start', 0, 'OFFLINE');
    const listener = vi.fn();
    t.synchronizer.subscribe(listener);
    expect(await t.sync()).toBe('waiting');
    expect(t.synchronizer.problem).toBe('Erro OFFLINE');
    expect(listener).toHaveBeenCalled();
    expect(await t.pending()).toBe(3);
    t.api.recover();
    expect(await t.sync()).toBe('done');
    expect(t.synchronizer.problem).toBeNull();
    expect(t.api.bodies<unknown[]>('points')[0]).toHaveLength(3);
  });

  it('se a conexão cair no meio, continua de onde parou, sem repetir o início', async () => {
    const t = await withRound();
    t.api.fail('points', 503, 'UNKNOWN');
    await t.sync();
    t.api.recover();
    await t.sync();
    expect(t.api.steps()).toEqual(['start', 'points']);
  });

  it('divide trajetos longos em lotes', async () => {
    const t = await withRound(301);
    await t.sync();
    expect(t.api.bodies<unknown[]>('points').map((p) => p.length)).toEqual([300, 1]);
  });

  it('não perde o que foi gravado durante o envio', async () => {
    const t = await withRound();
    t.api.onCall = async (step) => {
      if (step !== 'points') return;
      t.api.onCall = async () => {};
      await t.recorder.record([reading(50)], at(50));
    };
    await t.sync();
    const sent = t.api.bodies<unknown[]>('points').flat().length;
    expect(sent + (await t.pending())).toBe(4);
  });

  it('dois pedidos de envio ao mesmo tempo não duplicam nada', async () => {
    const t = await withRound();
    await Promise.all([t.sync(), t.sync(), t.sync()]);
    expect(t.api.steps()).toEqual(['start', 'points']);
  });

  it('se a API recusar o início, guarda o motivo e não insiste', async () => {
    const t = await withRound();
    t.api.fail('start', 409, 'ALREADY_STARTED');
    expect(await t.sync()).toBe('done');
    expect((await t.journal.latest('beto'))?.refusal).toBe('Erro ALREADY_STARTED');
    expect(await t.journal.active()).toBeNull();
    t.api.recover();
    await t.sync();
    expect(t.api.steps()).toEqual([]);
  });

  it.each([
    [429, 'TOO_MANY_REQUESTS'],
    [401, 'SESSION_EXPIRED'],
    [400, 'CLOCK_AHEAD'],
  ])('erro %i %s não é recusa: tenta de novo depois', async (status, code) => {
    const t = await withRound();
    t.api.fail('start', status, code);
    expect(await t.sync()).toBe('waiting');
    expect(await t.journal.active()).not.toBeNull();
  });

  it('QR code recusado avisa e não impede o resto', async () => {
    const t = await withRound();
    await t.journal.addScan('e1', 'oberon:velho', at(3));
    await t.journal.finish('e1', at(40));
    t.api.fail('scan', 400, 'UNKNOWN_QR_CODE');
    await t.sync();
    expect(t.api.steps()).toContain('finish');
    expect(await t.journal.scans('e1')).toEqual([
      { code: 'oberon:velho', visitedAt: at(3).toISOString(), refusal: 'Erro UNKNOWN_QR_CODE' },
    ]);
  });

  it('guarda a resposta do servidor, que diz qual ponto o código confirmou', async () => {
    const t = await withRound();
    await t.journal.addScan('e1', 'oberon:x', at(3));
    await t.sync();
    const { execution } = (await t.journal.latest('beto'))!;
    expect(execution?.checkpoints[1]).toMatchObject({ visitMethod: 'manual' });
    expect(await t.journal.scans('e1')).toEqual([]);
  });

  it('em um celular compartilhado, só envia o que é de quem está conectado', async () => {
    const t = await withRound();
    await t.synchronizer.run('caio');
    expect(t.api.steps()).toEqual([]);
    expect(await t.pending()).toBe(3);
  });
});
