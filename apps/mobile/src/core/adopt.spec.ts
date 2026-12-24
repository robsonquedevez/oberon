import type { ExecutionDto } from '@oberon/contracts';
import { describe, expect, it, vi } from 'vitest';
import { at, item, reading, setup } from '../testing/fixture';
import { Recorder } from './recorder';

describe('Continuar em outro celular', () => {
  it('grava e envia o trajeto sem começar a ronda de novo', async () => {
    const t = await setup();
    const execution = { id: 'e9', guardId: 'beto', startedAt: at(0).toISOString() } as ExecutionDto;
    await t.journal.adopt(item, execution);
    await t.journal.adopt(item, execution);
    await new Recorder(t.journal).record([reading(5)], at(5));
    await t.synchronizer.run('beto');
    expect(t.api.steps()).toEqual(['points']);
  });

  it('avisa quem acompanha o diário e deixa de avisar quem saiu', async () => {
    const t = await setup();
    const listener = vi.fn();
    const stop = t.journal.subscribe(listener);
    await t.begin();
    expect(listener).toHaveBeenCalled();
    stop();
    listener.mockClear();
    await t.journal.finish('e1', at(1));
    expect(listener).not.toHaveBeenCalled();
  });

  it('conta o que falta enviar e limpa o que é antigo e já foi resolvido', async () => {
    const t = await setup();
    await t.begin();
    await new Recorder(t.journal).record([reading(5)], at(5));
    expect(await t.journal.hasUnsent('beto')).toBe(true);
    await t.synchronizer.run('beto');
    expect(await t.journal.hasUnsent('beto')).toBe(false);
    await t.journal.prune(at(1000));
    expect(await t.journal.find('e1')).not.toBeNull();
    await t.journal.finish('e1', at(60));
    expect(await t.journal.hasUnsent('beto')).toBe(true);
    await t.synchronizer.run('beto');
    await t.journal.prune(at(1000));
    expect(await t.journal.find('e1')).toBeNull();
    expect(await t.journal.visits('e1')).toEqual({});
  });
});
