import { describe, expect, it } from 'vitest';
import { describeSchedule } from './schedule-text.js';

const base = {
  startsOn: '2026-12-01',
  endsOn: null,
  startTime: '20:00',
  endTime: '22:00',
  weekdays: [] as number[],
  timeZone: 'America/Sao_Paulo',
};

describe('describeSchedule', () => {
  it.each([
    [base, '01/12/2026, das 20:00 às 22:00'],
    [{ ...base, weekdays: [1, 3, 5] }, 'seg, qua e sex, das 20:00 às 22:00'],
    [{ ...base, weekdays: [0, 1, 2, 3, 4, 5, 6] }, 'todos os dias, das 20:00 às 22:00'],
    [{ ...base, weekdays: [1, 2, 3, 4, 5] }, 'segunda a sexta, das 20:00 às 22:00'],
    [
      { ...base, weekdays: [6], endsOn: '2026-12-31', startTime: '22:00', endTime: '02:00' },
      'sáb, das 22:00 às 02:00 do dia seguinte, até 31/12/2026',
    ],
    [
      { ...base, timeZone: 'America/Manaus' },
      '01/12/2026, das 20:00 às 22:00 (horário do Amazonas)',
    ],
  ])('%#: %j', (schedule, text) => {
    expect(describeSchedule(schedule)).toBe(text);
  });
});
