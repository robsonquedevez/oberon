import type { AgendaItemDto, ExecutionDto } from '@oberon/contracts';
import { describe, expect, it } from 'vitest';
import { agendaRows } from './agenda-status.js';

const item = (roundId: string, date = '2026-12-24') =>
  ({
    date,
    startsAt: '2026-12-24T11:00:00.000Z',
    endsAt: '2026-12-24T13:00:00.000Z',
    round: { id: roundId },
  }) as AgendaItemDto;
const execution = (roundId: string, status: ExecutionDto['status'], date = '2026-12-24') =>
  ({ roundId, date, status }) as ExecutionDto;
const statusAt = (time: string, executions: ExecutionDto[] = []) =>
  agendaRows([item('r1')], executions, new Date(`2026-12-24T${time}:00Z`))[0]!.status;

describe('agendaRows', () => {
  it('sem execução, vai de agendada para atrasada e depois para não feita', () => {
    expect(statusAt('10:59')).toBe('scheduled');
    expect(statusAt('11:09')).toBe('scheduled'); // dez minutos de tolerância
    expect(statusAt('11:11')).toBe('late');
    expect(statusAt('13:01')).toBe('missed');
  });

  it('com execução, mostra a situação dela', () => {
    expect(statusAt('12:00', [execution('r1', 'in_progress')])).toBe('in_progress');
    expect(statusAt('14:00', [execution('r1', 'finished')])).toBe('finished');
  });

  it('não confunde a execução de outro dia ou de outra ronda', () => {
    const others = [execution('r1', 'finished', '2026-12-23'), execution('r2', 'finished')];
    expect(statusAt('14:00', others)).toBe('missed');
  });
});
