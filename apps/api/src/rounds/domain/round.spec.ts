import { describe, expect, it } from 'vitest';
import { type CheckpointInput, Round } from './round.js';
import { Schedule } from './schedule.js';

const code = (value: string) => expect.objectContaining({ code: value });
const now = new Date('2026-12-24T12:00:00Z'); // 9h em São Paulo
const gate: CheckpointInput = { name: 'Portaria', latitude: -22.76, longitude: -47.7 };
let n = 0;
const nextId = () => `cp-${++n}`;

const at = (startsOn: string, startTime: string, weekdays: number[] = []) =>
  Schedule.create({
    startsOn,
    endsOn: null,
    startTime,
    endTime: '23:00',
    weekdays,
    timeZone: 'America/Sao_Paulo',
  });

function round(changes: Partial<Parameters<typeof Round.plan>[0]> = {}) {
  return Round.plan({
    id: 'r1',
    companyId: 'c1',
    title: ' Ronda do galpão ',
    guardId: 'g1',
    checkpoints: [gate],
    schedule: at('2026-12-24', '10:00'),
    now,
    nextId,
    ...changes,
  });
}

describe('Round', () => {
  it('planeja com título limpo, raio padrão de 30 m e nome para cada ponto', () => {
    const r = round({ checkpoints: [gate, { latitude: 1, longitude: 2, radiusMeters: 50 }] });
    expect(r.title).toBe('Ronda do galpão');
    expect(r.checkpoints).toEqual([
      {
        id: expect.any(String),
        name: 'Portaria',
        latitude: -22.76,
        longitude: -47.7,
        radiusMeters: 30,
      },
      { id: expect.any(String), name: 'Ponto 2', latitude: 1, longitude: 2, radiusMeters: 50 },
    ]);
  });

  it.each<[string, CheckpointInput[], string]>([
    ['nenhum ponto', [], 'INVALID_CHECKPOINTS'],
    ['mais de 15 pontos', Array.from({ length: 16 }, () => gate), 'INVALID_CHECKPOINTS'],
    ['latitude fora do mapa', [{ ...gate, latitude: 91 }], 'INVALID_CHECKPOINTS'],
    ['longitude fora do mapa', [{ ...gate, longitude: -181 }], 'INVALID_CHECKPOINTS'],
    ['coordenada que não é número', [{ ...gate, latitude: NaN }], 'INVALID_CHECKPOINTS'],
    ['raio menor que a precisão do GPS', [{ ...gate, radiusMeters: 5 }], 'INVALID_CHECKPOINTS'],
  ])('recusa %s', (_caso, checkpoints, expected) => {
    expect(() => round({ checkpoints })).toThrow(code(expected));
  });

  it('recusa título vazio', () => {
    expect(() => round({ title: '  ' })).toThrow(code('INVALID_TITLE'));
  });

  it('recusa começar no passado', () => {
    expect(() => round({ schedule: at('2026-12-24', '08:00') })).toThrow(code('ROUND_IN_THE_PAST'));
    expect(() => round({ schedule: at('2026-12-23', '10:00', [3]) })).toThrow(
      code('ROUND_IN_THE_PAST'),
    );
  });

  it('muda o título de uma ronda que já começou, mas não a agenda para o passado', () => {
    const later = new Date('2027-06-01T12:00:00Z');
    const r = round();
    expect(r.edit({ title: 'Novo' }, later, nextId).title).toBe('Novo');
    expect(() => r.edit({ schedule: at('2026-12-25', '10:00') }, later, nextId)).toThrow(
      code('ROUND_IN_THE_PAST'),
    );
  });

  it('ao editar os pontos, mantém o identificador dos que continuam', () => {
    const r = round();
    const kept = r.checkpoints[0]!.id;
    const edited = r.edit(
      {
        checkpoints: [
          { ...gate, name: 'Novo' },
          { ...gate, id: kept },
          { ...gate, id: 'inventado' },
        ],
      },
      now,
      nextId,
    );
    const ids = edited.checkpoints.map((c) => c.id);
    expect(ids[1]).toBe(kept);
    expect(ids).not.toContain('inventado');
    expect(new Set(ids).size).toBe(3);
  });

  it('cancelada, não pode mais ser editada', () => {
    expect(() => round().cancel(now).edit({ title: 'x' }, now, nextId)).toThrow(
      code('ROUND_CANCELLED'),
    );
  });
});
