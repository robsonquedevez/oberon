import { describe, expect, it } from 'vitest';
import { Round } from '../../rounds/domain/round.js';
import { Schedule } from '../../rounds/domain/schedule.js';
import { Execution } from './execution.js';
import { buildReport } from './report.js';

const code = (value: string) => expect.objectContaining({ code: value });
const at = (date: string, time = '11:00') => new Date(`${date}T${time}:00Z`);

/** Todos os dias, das 8h às 10h em São Paulo, a partir de 01/12/2026. */
const round = Round.plan({
  id: 'r1',
  companyId: 'c1',
  title: 'Galpão',
  guardId: 'beto',
  checkpoints: [
    { latitude: 0, longitude: 0 },
    { latitude: 1, longitude: 1 },
  ],
  schedule: Schedule.create({
    startsOn: '2026-12-01',
    endsOn: null,
    startTime: '08:00',
    endTime: '10:00',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    timeZone: 'America/Sao_Paulo',
  }),
  now: at('2026-11-01'),
  nextId: () => crypto.randomUUID(),
});

function done(date: string, visited: number) {
  const startedAt = at(date);
  const points = [0, 1].slice(0, visited).map((position) => ({
    recordedAt: startedAt,
    latitude: position,
    longitude: position,
    accuracyMeters: 5,
    mocked: false,
  }));
  return Execution.start({ id: date, round, date, startedAt, now: startedAt })
    .record(points, startedAt)
    .execution.finish(at(date, '12:00'), at(date, '12:00'));
}

describe('buildReport', () => {
  const now = at('2026-12-05', '12:00'); // 9h do dia 5, com a ronda do dia ainda possível

  it('inclui o primeiro e o último dia e mostra as rondas que não foram feitas', () => {
    const report = buildReport({
      round,
      executions: [done('2026-12-03', 1), done('2026-12-01', 2)],
      from: '2026-12-01',
      to: '2026-12-06',
      now,
    });
    expect(report.occurrences.map((o) => [o.date, o.status])).toEqual([
      ['2026-12-01', 'finished'],
      ['2026-12-02', 'missed'],
      ['2026-12-03', 'finished'],
      ['2026-12-04', 'missed'],
      ['2026-12-05', 'pending'],
      ['2026-12-06', 'pending'],
    ]);
    expect(report.summary).toEqual({
      planned: 6,
      executed: 2,
      missed: 2,
      averageCoveragePercent: 75,
    });
  });

  it('mantém execuções de dias que saíram da agenda depois de uma edição', () => {
    const moved = round.edit(
      { schedule: Schedule.create({ ...round.schedule.props, startsOn: '2026-12-04' }) },
      at('2026-12-03', '20:00'),
      () => 'x',
    );
    const report = buildReport({
      round: moved,
      executions: [done('2026-12-02', 2)],
      from: '2026-12-01',
      to: '2026-12-04',
      now,
    });
    expect(report.occurrences.map((o) => o.date)).toEqual(['2026-12-02', '2026-12-04']);
  });

  it('ronda cancelada ainda mostra o que não foi feito antes do cancelamento', () => {
    const report = buildReport({
      round: round.cancel(at('2026-12-03', '20:00')),
      executions: [],
      from: '2026-12-01',
      to: '2026-12-06',
      now,
    });
    expect(report.occurrences.map((o) => [o.date, o.status])).toEqual([
      ['2026-12-01', 'missed'],
      ['2026-12-02', 'missed'],
      ['2026-12-03', 'missed'],
    ]);
  });

  it('sem nenhuma execução, a média fica vazia em vez de zero', () => {
    const report = buildReport({
      round,
      executions: [],
      from: '2026-12-10',
      to: '2026-12-10',
      now,
    });
    expect(report.summary.averageCoveragePercent).toBeNull();
  });

  it('recusa período invertido ou maior que 93 dias', () => {
    const build = (from: string, to: string) =>
      buildReport({ round, executions: [], from, to, now });
    expect(() => build('2026-12-02', '2026-12-01')).toThrow(code('INVALID_PERIOD'));
    expect(() => build('2026-01-01', '2026-04-04')).toThrow(code('INVALID_PERIOD'));
    expect(() => build('2026-01-01', '2026-04-03')).not.toThrow();
  });
});
