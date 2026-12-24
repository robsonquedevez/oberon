import { describe, expect, it } from 'vitest';
import { Schedule, type ScheduleProps } from './schedule.js';

const code = (value: string) => expect.objectContaining({ code: value });
const SP = 'America/Sao_Paulo';

/** Quinta-feira, 24/12/2026, das 8h às 10h em São Paulo (UTC-3). */
function schedule(changes: Partial<ScheduleProps> = {}) {
  return Schedule.create({
    startsOn: '2026-12-24',
    endsOn: null,
    startTime: '08:00',
    endTime: '10:00',
    weekdays: [],
    timeZone: SP,
    ...changes,
  });
}
const daily = { weekdays: [0, 1, 2, 3, 4, 5, 6] as const };

describe('Schedule', () => {
  describe('ocorrências', () => {
    it('sem repetição, acontece só na data de início', () => {
      expect(schedule().occurrenceOn('2026-12-24')).toEqual({
        date: '2026-12-24',
        startsAt: new Date('2026-12-24T11:00:00Z'),
        endsAt: new Date('2026-12-24T13:00:00Z'),
      });
      expect(schedule().occurrenceOn('2026-12-31')).toBeNull();
    });

    it('com repetição, acontece nos dias marcados, a partir do início e até o fim, inclusive', () => {
      const s = schedule({ weekdays: [1, 4], endsOn: '2026-12-31' });
      const happens = (date: string) => s.occurrenceOn(date) !== null;
      expect(happens('2026-12-24')).toBe(true); // quinta
      expect(happens('2026-12-28')).toBe(true); // segunda
      expect(happens('2026-12-25')).toBe(false); // sexta
      expect(happens('2026-12-31')).toBe(true); // última quinta
      expect(happens('2026-12-21')).toBe(false); // antes do início
      expect(happens('2027-01-04')).toBe(false); // depois do fim
    });

    it('pode atravessar a meia-noite', () => {
      const night = schedule({ startTime: '22:00', endTime: '06:00' });
      expect(night.occurrenceOn('2026-12-24')).toMatchObject({
        startsAt: new Date('2026-12-25T01:00:00Z'),
        endsAt: new Date('2026-12-25T09:00:00Z'),
      });
    });

    it('respeita o fuso do local', () => {
      const manaus = schedule({ timeZone: 'America/Manaus' });
      expect(manaus.occurrenceOn('2026-12-24')?.startsAt).toEqual(new Date('2026-12-24T12:00:00Z'));
    });
  });

  describe('ocorrências de um dia', () => {
    it('inclui a ronda da noite anterior que ainda termina nesse dia', () => {
      const night = schedule({ ...daily, startTime: '22:00', endTime: '06:00' });
      expect(night.occurrencesTouching('2026-12-26').map((o) => o.date)).toEqual([
        '2026-12-25',
        '2026-12-26',
      ]);
    });

    it('não inclui a que terminou exatamente à meia-noite', () => {
      const evening = schedule({ ...daily, startTime: '22:00', endTime: '00:00' });
      expect(evening.occurrencesTouching('2026-12-26').map((o) => o.date)).toEqual(['2026-12-26']);
    });
  });

  describe('validação', () => {
    it.each<[string, Partial<ScheduleProps>]>([
      ['início igual ao fim', { endTime: '08:00' }],
      ['data que não existe', { startsOn: '2026-02-30' }],
      ['horário que não existe', { startTime: '24:30' }],
      ['fim antes do início', { ...daily, endsOn: '2026-12-01' }],
      ['data final sem repetição', { endsOn: '2026-12-31' }],
      ['fuso desconhecido', { timeZone: 'Marte/Base' }],
      ['repetição que nunca acontece', { weekdays: [1], endsOn: '2026-12-26' }],
    ])('recusa %s', (_caso, changes) => {
      expect(() => schedule(changes)).toThrow(code('INVALID_SCHEDULE'));
    });
  });

  describe('conflito', () => {
    const conflict = (a: Partial<ScheduleProps>, b: Partial<ScheduleProps>) => {
      const result = schedule(a).conflictsWith(schedule(b));
      expect(schedule(b).conflictsWith(schedule(a))).toBe(result);
      return result;
    };

    it('detecta sobreposição parcial, inclusive quando uma engloba a outra', () => {
      expect(conflict({}, { startTime: '09:00', endTime: '11:00' })).toBe(true);
      expect(conflict({}, { startTime: '07:00', endTime: '12:00' })).toBe(true);
      expect(conflict({}, {})).toBe(true);
    });

    it('permite uma logo depois da outra', () => {
      expect(conflict({}, { startTime: '10:00', endTime: '11:00' })).toBe(false);
    });

    it('compara uma ronda única com uma repetida', () => {
      const thursdays = { weekdays: [4] as const };
      expect(conflict(thursdays, { startsOn: '2027-03-04' })).toBe(true);
      expect(conflict(thursdays, { startsOn: '2027-03-05' })).toBe(false);
    });

    it('compara duas repetidas pelos dias em comum e pelo período', () => {
      expect(conflict({ weekdays: [1, 3] }, { weekdays: [3, 5] })).toBe(true);
      expect(conflict({ weekdays: [1, 3] }, { weekdays: [2, 5] })).toBe(false);
      expect(
        conflict({ ...daily, endsOn: '2026-12-31' }, { ...daily, startsOn: '2027-01-01' }),
      ).toBe(false);
    });

    it('enxerga a madrugada do dia seguinte', () => {
      const night = { startTime: '22:00', endTime: '06:00' };
      const dawn = { startTime: '05:00', endTime: '07:00' };
      expect(conflict({ ...night, weekdays: [6] }, { ...dawn, weekdays: [0] })).toBe(true);
      expect(conflict({ ...night, weekdays: [6] }, { ...dawn, weekdays: [6] })).toBe(false);
      expect(
        conflict(
          { ...night, ...daily, endsOn: '2026-12-31' },
          { ...dawn, ...daily, startsOn: '2027-01-01' },
        ),
      ).toBe(true);
    });

    it('compara horários reais entre fusos diferentes', () => {
      const manaus = { timeZone: 'America/Manaus' };
      expect(conflict({}, { ...manaus, startTime: '09:00', endTime: '10:00' })).toBe(false);
      expect(conflict({}, { ...manaus, startTime: '08:30', endTime: '10:00' })).toBe(true);
    });

    it('concorda com a comparação dia a dia em agendas variadas', () => {
      const days = Array.from({ length: 50 }, (_, i) =>
        new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10),
      );
      // Gerador fixo, para a falha ser reproduzível.
      let seed = 7;
      const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      const time = () => `${String(pick(24)).padStart(2, '0')}:00`;
      const random = () => {
        const startTime = time();
        let endTime = time();
        while (endTime === startTime) endTime = time();
        const weekdays = daily.weekdays.filter(() => pick(4) === 0);
        const from = pick(20);
        const endsOn = weekdays.length > 0 && pick(2) ? days[from + 7 + pick(10)]! : null;
        return schedule({ startsOn: days[from]!, startTime, endTime, weekdays, endsOn });
      };
      const occurrences = (s: Schedule) => days.flatMap((d) => s.occurrenceOn(d) ?? []);

      let conflicts = 0;
      for (let i = 0; i < 400; i++) {
        const [a, b] = [random(), random()];
        const expected = occurrences(a).some((x) =>
          occurrences(b).some((y) => x.startsAt < y.endsAt && y.startsAt < x.endsAt),
        );
        expect(a.conflictsWith(b), JSON.stringify([a.props, b.props])).toBe(expected);
        if (expected) conflicts++;
      }
      expect(conflicts).toBeGreaterThan(20);
      expect(conflicts).toBeLessThan(380);
    });
  });
});
