import { describe, expect, it } from 'vitest';
import { at, setup } from '../testing/fixture';
import { confirmByCode } from './confirm-by-code';

async function withRound() {
  const t = await setup();
  await t.begin();
  await t.synchronizer.run('beto');
  const scan = (code: string) =>
    confirmByCode(t.journal, t.synchronizer, { executionId: 'e1', code, now: at(5) });
  return { ...t, scan };
}

describe('confirmByCode', () => {
  it('diz qual ponto foi confirmado', async () => {
    const t = await withRound();
    expect(await t.scan('oberon:x')).toEqual({ result: 'confirmed', checkpoint: 'Pátio' });
  });

  it('um código que não é do Oberon nem chega a ser guardado', async () => {
    const t = await withRound();
    expect((await t.scan('https://exemplo.com')).result).toBe('refused');
    expect(await t.journal.scans('e1')).toEqual([]);
  });

  it('mostra por que o servidor recusou', async () => {
    const t = await withRound();
    t.api.fail('scan', 422, 'UNKNOWN_QR_CODE');
    expect(await t.scan('oberon:x')).toEqual({ result: 'refused', reason: 'Erro UNKNOWN_QR_CODE' });
  });

  it('sem internet, guarda para conferir depois', async () => {
    const t = await withRound();
    t.api.fail('scan', 0, 'OFFLINE');
    expect(await t.scan('oberon:x')).toEqual({ result: 'stored' });
    expect(await t.journal.scans('e1')).toHaveLength(1);
  });

  it('ler de novo o código de um ponto já confirmado não é erro', async () => {
    const t = await withRound();
    await t.scan('oberon:x');
    expect(await t.scan('oberon:x')).toEqual({ result: 'confirmed', checkpoint: null });
  });

  it('se um envio já estava em curso, a leitura vai logo em seguida', async () => {
    const t = await withRound();
    const other = t.synchronizer.run('beto');
    expect((await t.scan('oberon:x')).result).toBe('confirmed');
    await other;
  });
});
