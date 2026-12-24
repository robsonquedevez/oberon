import { DomainError } from '../../shared/domain/domain-error.js';
import {
  addDays,
  instantOf,
  isLocalDate,
  isLocalTime,
  isTimeZone,
  type LocalDate,
  weekdayOf,
} from './calendar.js';

export interface ScheduleProps {
  startsOn: LocalDate;
  /** Última data, inclusive. Só vale para rondas repetidas. */
  endsOn: LocalDate | null;
  startTime: string;
  /** Menor que o início quando a ronda atravessa a meia-noite. */
  endTime: string;
  /** Dias da semana em que se repete, de 0 (domingo) a 6 (sábado). Vazio: acontece uma vez. */
  weekdays: readonly number[];
  timeZone: string;
}

export interface Occurrence {
  /** Data local em que a ocorrência começa. */
  date: LocalDate;
  startsAt: Date;
  endsAt: Date;
}

export class Schedule {
  private constructor(readonly props: Readonly<ScheduleProps>) {}

  static create(input: ScheduleProps): Schedule {
    const weekdays = [...new Set(input.weekdays)].sort((a, b) => a - b);
    const { startsOn, endsOn, startTime, endTime, timeZone } = input;

    if (!isLocalDate(startsOn) || (endsOn !== null && !isLocalDate(endsOn))) {
      throw invalid('Informe datas válidas.');
    }
    if (!isLocalTime(startTime) || !isLocalTime(endTime))
      throw invalid('Informe horários válidos.');
    if (startTime === endTime) throw invalid('O início e o fim precisam ser diferentes.');
    if (!isTimeZone(timeZone)) throw invalid('Fuso horário desconhecido.');
    if (weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      throw invalid('Dia da semana inválido.');
    }
    if (endsOn !== null && weekdays.length === 0) {
      throw invalid('Só rondas repetidas têm data final.');
    }

    const schedule = new Schedule({ startsOn, endsOn, startTime, endTime, weekdays, timeZone });
    if (!schedule.firstOccurrence()) {
      throw invalid('A ronda não acontece nenhuma vez nesse período.');
    }
    return schedule;
  }

  static restore(props: ScheduleProps): Schedule {
    return new Schedule(props);
  }

  get timeZone(): string {
    return this.props.timeZone;
  }

  firstOccurrence(): Occurrence | null {
    return this.occurrencesBetween(this.props.startsOn, addDays(this.props.startsOn, 6))[0] ?? null;
  }

  occurrenceOn(date: LocalDate): Occurrence | null {
    const { startsOn, endsOn, startTime, endTime, weekdays, timeZone } = this.props;
    const happens =
      weekdays.length === 0
        ? date === startsOn
        : date >= startsOn &&
          (endsOn === null || date <= endsOn) &&
          weekdays.includes(weekdayOf(date));
    if (!happens) return null;

    const endDate = endTime < startTime ? addDays(date, 1) : date;
    return {
      date,
      startsAt: instantOf(date, startTime, timeZone),
      endsAt: instantOf(endDate, endTime, timeZone),
    };
  }

  /** Ocorrências que têm algum momento no dia local informado. */
  occurrencesTouching(date: LocalDate): Occurrence[] {
    const dayStart = instantOf(date, '00:00', this.props.timeZone);
    return this.occurrencesBetween(addDays(date, -1), date).filter((o) => o.endsAt > dayStart);
  }

  conflictsWith(other: Schedule): boolean {
    // Depois que as duas agendas começaram, o padrão se repete a cada semana. Basta comparar
    // essa semana, com um dia a mais de cada lado para rondas noturnas e fusos diferentes.
    const latestStart =
      this.props.startsOn > other.props.startsOn ? this.props.startsOn : other.props.startsOn;
    const from = addDays(latestStart, -1);
    const to = addDays(latestStart, 8);

    const theirs = other.occurrencesBetween(from, to);
    return this.occurrencesBetween(from, to).some((a) =>
      theirs.some((b) => a.startsAt < b.endsAt && b.startsAt < a.endsAt),
    );
  }

  /** Ocorrências que começam entre as duas datas, inclusive. */
  occurrencesBetween(from: LocalDate, to: LocalDate): Occurrence[] {
    const found: Occurrence[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const occurrence = this.occurrenceOn(date);
      if (occurrence) found.push(occurrence);
    }
    return found;
  }
}

function invalid(message: string): DomainError {
  return new DomainError('invalid', 'INVALID_SCHEDULE', message);
}
