import { describe, expect, it } from 'vitest';
import { Round } from '../../rounds/domain/round.js';
import { Schedule } from '../../rounds/domain/schedule.js';
import { Execution, type TrackPoint } from './execution.js';

const code = (value: string) => expect.objectContaining({ code: value });
const MINUTE = 60_000;
const DAY = '2026-12-24';
const planned = new Date('2026-12-24T11:00:00Z'); // 8h em São Paulo, até as 10h
const after = (minutes: number) => new Date(planned.getTime() + minutes * MINUTE);

const gate = { latitude: -22.76, longitude: -47.7 };
const yard = { latitude: -22.762, longitude: -47.7 };
/** Cerca de 0,00001 grau de latitude por 1,1 metro. */
const metersNorth = (from: typeof gate, meters: number) => ({
  ...from,
  latitude: from.latitude + meters / 111_195,
});

let n = 0;
const round = Round.plan({
  id: 'r1',
  companyId: 'c1',
  title: 'Galpão',
  guardId: 'beto',
  checkpoints: [
    { name: 'Portaria', ...gate },
    { name: 'Pátio', ...yard },
  ],
  schedule: Schedule.create({
    startsOn: DAY,
    endsOn: null,
    startTime: '08:00',
    endTime: '10:00',
    weekdays: [],
    timeZone: 'America/Sao_Paulo',
  }),
  now: after(-600),
  nextId: () => `cp${++n}`,
});

function start(changes: { date?: string; startedAt?: Date; now?: Date } = {}) {
  const startedAt = changes.startedAt ?? planned;
  return Execution.start({ id: 'e1', round, date: DAY, startedAt, now: startedAt, ...changes });
}

function point(minutes: number, position = gate, extra: Partial<TrackPoint> = {}): TrackPoint {
  return { recordedAt: after(minutes), ...position, accuracyMeters: 8, mocked: false, ...extra };
}

describe('iniciar', () => {
  it('guarda uma cópia do que foi planejado', () => {
    const e = start();
    expect(e).toMatchObject({ roundId: 'r1', guardId: 'beto', roundTitle: 'Galpão', date: DAY });
    expect(e.plannedEnd).toEqual(after(120));
    expect(e.checkpoints.map((c) => [c.name, c.visitedAt])).toEqual([
      ['Portaria', null],
      ['Pátio', null],
    ]);
  });

  it('aceita até 30 minutos antes e até o fim previsto', () => {
    expect(() => start({ startedAt: after(-30) })).not.toThrow();
    expect(() => start({ startedAt: after(119) })).not.toThrow();
    expect(() => start({ startedAt: after(-31) })).toThrow(code('OUTSIDE_ROUND_TIME'));
    expect(() => start({ startedAt: after(121) })).toThrow(code('OUTSIDE_ROUND_TIME'));
  });

  it('aceita um início feito sem internet e enviado horas depois', () => {
    expect(start({ now: after(600) }).startedAt).toEqual(planned);
  });

  it('recusa horário no futuro, com folga de 5 minutos para o relógio do celular', () => {
    expect(() => start({ now: after(-5) })).not.toThrow();
    expect(() => start({ now: after(-6) })).toThrow(code('CLOCK_AHEAD'));
  });

  it('recusa dia em que a ronda não acontece e ronda cancelada', () => {
    expect(() => start({ date: '2026-12-25' })).toThrow(code('NO_OCCURRENCE'));
    expect(() =>
      Execution.start({
        id: 'e1',
        round: round.cancel(planned),
        date: DAY,
        startedAt: planned,
        now: planned,
      }),
    ).toThrow(code('ROUND_CANCELLED'));
  });
});

describe('registrar trajeto', () => {
  const visits = (e: Execution) => e.checkpoints.map((c) => c.visitedAt);

  it('marca o ponto quando o vigilante entra no raio', () => {
    const { execution } = start().record(
      [point(1, metersNorth(gate, 31)), point(2, metersNorth(gate, 29)), point(3)],
      after(5),
    );
    expect(visits(execution)).toEqual([after(2), null]);
  });

  it('mantém a visita mais antiga, mesmo com lotes fora de ordem', () => {
    const later = start().record([point(20), point(25, yard)], after(30)).execution;
    const both = later.record([point(10)], after(31)).execution;
    expect(visits(both)).toEqual([after(10), after(25)]);
  });

  it('localização imprecisa ou simulada entra no trajeto, mas não valida ponto', () => {
    const result = start().record(
      [point(1, gate, { accuracyMeters: 51 }), point(2, gate, { mocked: true })],
      after(5),
    );
    expect(result.accepted).toHaveLength(2);
    expect(visits(result.execution)).toEqual([null, null]);
  });

  it('ignora o que foi gravado fora da ronda, sem perder o resto do lote', () => {
    const ongoing = start().record(
      [point(-1), point(1), point(60)], // antes do início, válido e no futuro
      after(10),
    );
    expect(ongoing.accepted.map((p) => p.recordedAt)).toEqual([after(1)]);

    const finished = start().finish(after(50), after(50));
    const late = finished.record([point(49, yard), point(51)], after(600));
    expect(late.accepted.map((p) => p.recordedAt)).toEqual([after(49)]);
    expect(visits(late.execution)).toEqual([null, after(49)]);
  });

  it('para de coletar 4 horas depois do fim previsto, se ninguém encerrar', () => {
    const result = start().record([point(120 + 239), point(120 + 241)], after(1000));
    expect(result.accepted).toHaveLength(1);
  });

  it('ignora coordenada impossível', () => {
    const bad = [
      point(1, { latitude: 91, longitude: 0 }),
      point(2, { latitude: 0, longitude: 181 }),
    ];
    expect(start().record(bad, after(5)).accepted).toEqual([]);
  });
});

describe('confirmar o ponto pelo QR code', () => {
  const [gateId, yardId] = round.checkpoints.map((c) => c.id) as [string, string];
  const visits = (e: Execution) => e.checkpoints.map((c) => [c.visitMethod, c.visitedAt]);

  it('registra a visita como manual e conta na cobertura', () => {
    const e = start().confirmByCode(yardId, after(5), after(5));
    expect(visits(e)).toEqual([
      [null, null],
      ['manual', after(5)],
    ]);
    expect(e).toMatchObject({ visitedCount: 1, manualCount: 1, coveragePercent: 50 });
  });

  it('vale o GPS quando os dois confirmam, em qualquer ordem de chegada', () => {
    const codeFirst = start()
      .confirmByCode(gateId, after(5), after(5))
      .record([point(8)], after(9)).execution;
    const gpsFirst = start()
      .record([point(8)], after(9))
      .execution.confirmByCode(gateId, after(5), after(9));
    for (const e of [codeFirst, gpsFirst]) {
      expect(visits(e)[0]).toEqual(['gps', after(8)]);
      expect(e.manualCount).toBe(0);
    }
  });

  it('ler de novo mantém a leitura mais antiga', () => {
    const e = start().confirmByCode(gateId, after(9), after(9));
    expect(visits(e.confirmByCode(gateId, after(5), after(9)))[0]).toEqual(['manual', after(5)]);
    expect(visits(e.confirmByCode(gateId, after(12), after(12)))[0]).toEqual(['manual', after(9)]);
  });

  it('aceita a leitura enviada depois, mas não a feita fora da ronda', () => {
    const finished = start().finish(after(50), after(50));
    expect(finished.confirmByCode(gateId, after(49), after(600)).visitedCount).toBe(1);
    for (const minutes of [-1, 51]) {
      expect(() => finished.confirmByCode(gateId, after(minutes), after(600))).toThrow(
        code('OUTSIDE_EXECUTION'),
      );
    }
  });

  it('recusa ponto que não é desta ronda', () => {
    expect(() => start().confirmByCode('outro', after(1), after(1))).toThrow(
      code('UNKNOWN_QR_CODE'),
    );
  });
});

describe('encerrar', () => {
  it('calcula duração e cobertura', () => {
    const e = start()
      .record([point(1)], after(2))
      .execution.finish(after(90), after(90));
    expect(e.status(after(90))).toBe('finished');
    expect(e.durationSeconds).toBe(90 * 60);
    expect(e.coveragePercent).toBe(50);
  });

  it('encerrar de novo mantém o primeiro horário', () => {
    const e = start().finish(after(90), after(90)).finish(after(95), after(95));
    expect(e.finishedAt).toEqual(after(90));
  });

  it('recusa encerrar antes de começar ou no futuro', () => {
    expect(() => start().finish(after(-1), after(10))).toThrow(code('INVALID_FINISH'));
    expect(() => start().finish(after(30), after(10))).toThrow(code('CLOCK_AHEAD'));
  });

  it('sem encerramento, passa a "não encerrada" 4 horas depois do fim previsto', () => {
    expect(start().status(after(120 + 239))).toBe('in_progress');
    expect(start().status(after(120 + 241))).toBe('unfinished');
  });
});
