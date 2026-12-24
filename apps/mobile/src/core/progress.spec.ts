import type { ExecutionDto } from '@oberon/contracts';
import { describe, expect, it } from 'vitest';
import { at, gate, item, yard } from '../testing/fixture';
import { canStart, directionTo, mergeVisits } from './progress';

describe('canStart', () => {
  it('segue a janela da API: 30 minutos antes até o fim previsto', () => {
    expect(canStart(item, at(-31))).toBe(false);
    expect(canStart(item, at(-30))).toBe(true);
    expect(canStart(item, at(120))).toBe(true);
    expect(canStart(item, at(121))).toBe(false);
  });
});

describe('mergeVisits', () => {
  const [first, second] = item.round.checkpoints;
  const server = {
    checkpoints: [
      { ...first!, visitedAt: null, visitMethod: null },
      { ...second!, visitedAt: at(5).toISOString(), visitMethod: 'manual' },
    ],
  } as ExecutionDto;

  it('junta o que o servidor confirmou com o que o celular acabou de ver', () => {
    const visits = mergeVisits(item, server, { cp1: at(3).toISOString() });
    expect(visits.map((v) => v.visitMethod)).toEqual(['gps', 'manual']);
  });
  it('o GPS local vale mais do que o registro manual, como na API', () => {
    const visits = mergeVisits(item, server, { cp2: at(8).toISOString() });
    expect(visits[1]).toMatchObject({ visitMethod: 'gps', visitedAt: at(8).toISOString() });
  });
  it('funciona antes de qualquer resposta do servidor', () => {
    expect(mergeVisits(item, null, {}).map((v) => v.visitedAt)).toEqual([null, null]);
  });
});

describe('directionTo', () => {
  it('diz a distância e o rumo até o ponto', () => {
    expect(directionTo(gate, yard)).toBe('220 m ao sul');
    expect(directionTo(yard, gate)).toBe('220 m ao norte');
    expect(directionTo(gate, { ...gate, longitude: -47.69 })).toBe('1,0 km a leste');
    expect(directionTo(gate, { latitude: -22.759, longitude: -47.701 })).toBe('150 m a noroeste');
  });

  it('de muito perto, não arrisca uma direção', () => {
    expect(directionTo(gate, gate)).toBe('a menos de 10 m');
  });
});
