import type { ScheduleDto } from '@oberon/contracts';
import { formatDate } from '../../lib/format.js';
import { TIME_ZONES } from './round-form.js';

export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function describeSchedule(schedule: ScheduleDto): string {
  const { startsOn, endsOn, startTime, endTime, weekdays, timeZone } = schedule;
  const days = weekdays.length ? describeWeekdays(weekdays) : formatDate(startsOn);
  const nextDay = endTime < startTime ? ' do dia seguinte' : '';
  const until = endsOn ? `, até ${formatDate(endsOn)}` : '';
  const zone = timeZone === 'America/Sao_Paulo' ? '' : ` (horário ${zoneName(timeZone)})`;
  return `${days}, das ${startTime} às ${endTime}${nextDay}${until}${zone}`;
}

function describeWeekdays(weekdays: number[]): string {
  const sorted = [...weekdays].sort();
  if (sorted.length === 7) return 'todos os dias';
  if (sorted.join('') === '12345') return 'segunda a sexta';
  const names = sorted.map((day) => WEEKDAYS[day]);
  const last = names.pop();
  return names.length ? `${names.join(', ')} e ${last}` : last!;
}

const zoneName = (id: string) => {
  const zone = TIME_ZONES.find((z) => z.id === id);
  return zone ? `${zone.preposition} ${zone.label}` : `de ${id}`;
};
