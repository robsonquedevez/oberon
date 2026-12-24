import { describe, expect, it } from 'vitest';
import { at, reading, setup, yard } from '../testing/fixture';
import { Recorder } from './recorder';

async function recording() {
  const t = await setup();
  await t.begin();
  const recorder = new Recorder(t.journal);
  const times = async () => (await t.journal.points('e1', 100)).map((p) => p.recordedAt);
  return { ...t, recorder, times };
}

describe('Recorder', () => {
  it('guarda as localizações e marca o ponto visitado, sem internet', async () => {
    const t = await recording();
    expect(await t.recorder.record([reading(1), reading(2, yard)], at(2))).toBe('continue');
    expect(await t.times()).toEqual([at(1).toISOString(), at(2).toISOString()]);
    expect(await t.journal.visits('e1')).toEqual({
      cp1: at(1).toISOString(),
      cp2: at(2).toISOString(),
    });
  });

  it('mantém a primeira visita e não conta leitura simulada', async () => {
    const t = await recording();
    await t.recorder.record([{ ...reading(1), mocked: true }, reading(2), reading(3)], at(3));
    expect(await t.journal.visits('e1')).toEqual({ cp1: at(2).toISOString() });
    expect(await t.times()).toHaveLength(3);
  });

  it('parado, guarda um ponto a cada dez segundos; andando, guarda antes', async () => {
    const t = await recording();
    const moved = { latitude: -22.76008, longitude: -47.7 }; // cerca de 9 m
    await t.recorder.record(
      [reading(1), reading(1.05), reading(1.1, moved), reading(1.15, moved), reading(1.3, moved)],
      at(2),
    );
    expect(await t.times()).toEqual([1, 1.1, 1.3].map((m) => at(m).toISOString()));
  });

  it('marca a visita mesmo quando a leitura é parecida demais para ser guardada', async () => {
    const t = await recording();
    await t.recorder.record([{ ...reading(1), accuracyMeters: 80 }, reading(1.05)], at(2));
    expect(await t.journal.visits('e1')).toEqual({ cp1: at(1.05).toISOString() });
    // A leitura que prova a visita precisa chegar ao servidor.
    expect(await t.times()).toContain(at(1.05).toISOString());
  });

  it('manda parar o GPS quando não há ronda ou ela passou do prazo', async () => {
    const t = await recording();
    expect(await t.recorder.record([reading(361)], at(361))).toBe('stop');
    await t.journal.finish('e1', at(30));
    expect(await t.recorder.record([reading(31)], at(31))).toBe('stop');
    expect(await t.times()).toEqual([]);
  });

  it('ignora leitura anterior ao início, que o sistema guarda em cache', async () => {
    const t = await recording();
    await t.recorder.record([reading(-1)], at(0));
    expect(await t.times()).toEqual([]);
  });
});
