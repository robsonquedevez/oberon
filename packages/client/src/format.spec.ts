import { describe, expect, it } from 'vitest';
import { addDays, formatDate, formatDuration, formatTime, localToday } from './format.js';

describe('formatos', () => {
  it('mostra a data local sem pular um dia por causa do fuso', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026');
  });
  it('soma dias, virando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('usa o dia do calendário local', () => {
    expect(localToday(new Date(2026, 11, 24, 23, 30))).toBe('2026-12-24');
  });
  it('mostra o horário no fuso da ronda', () => {
    expect(formatTime('2026-12-24T12:05:00Z', 'America/Sao_Paulo')).toBe('09:05');
  });
  it('mostra a duração', () => {
    expect(formatDuration(5400)).toBe('1 h 30 min');
    expect(formatDuration(1800)).toBe('30 min');
    expect(formatDuration(20)).toBe('menos de 1 min');
    expect(formatDuration(null)).toBe('–');
  });
});
