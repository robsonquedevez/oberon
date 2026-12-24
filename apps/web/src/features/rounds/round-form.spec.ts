import type { RoundDto } from '@oberon/contracts';
import { describe, expect, it } from 'vitest';
import { emptyForm, formOf, toCreateInput, toUpdateInput, validate } from './round-form.js';

const round: RoundDto = {
  id: 'r1',
  title: 'Galpão',
  guardId: 'g1',
  status: 'active',
  checkpoints: [{ id: 'c1', name: 'Portaria', latitude: -22, longitude: -47, radiusMeters: 30 }],
  schedule: {
    startsOn: '2026-12-01',
    endsOn: null,
    startTime: '08:00',
    endTime: '10:00',
    weekdays: [1, 3],
    timeZone: 'America/Sao_Paulo',
  },
  createdAt: '2026-11-01T00:00:00.000Z',
};

describe('formulário de ronda', () => {
  it('editar sem mudar nada não envia nada', () => {
    expect(toUpdateInput(round, formOf(round))).toEqual({});
  });

  it('envia só o que mudou, sem reenviar a agenda de uma ronda que já começou', () => {
    expect(toUpdateInput(round, { ...formOf(round), title: 'Pátio' })).toEqual({ title: 'Pátio' });
  });

  it('mantém o id dos pontos que já existiam e omite o dos novos', () => {
    const form = formOf(round);
    const added = { key: 'novo', name: '', latitude: 1, longitude: 2, radiusMeters: 50 };
    const { checkpoints } = toUpdateInput(round, {
      ...form,
      checkpoints: [...form.checkpoints, added],
    });
    expect(checkpoints).toEqual([
      { id: 'c1', name: 'Portaria', latitude: -22, longitude: -47, radiusMeters: 30 },
      { latitude: 1, longitude: 2, radiusMeters: 50 },
    ]);
  });

  it('ao desligar a repetição, descarta os dias e a data final', () => {
    const form = { ...formOf(round), repeats: false, endsOn: '2026-12-31' };
    expect(toCreateInput(form).schedule).toMatchObject({ weekdays: [], endsOn: null });
  });

  it('aponta o que falta preencher', () => {
    const problems = validate({ ...emptyForm('2026-12-24'), repeats: true });
    expect(Object.keys(problems).sort()).toEqual(['checkpoints', 'guardId', 'title', 'weekdays']);
    expect(validate(formOf(round))).toEqual({});
  });
});
