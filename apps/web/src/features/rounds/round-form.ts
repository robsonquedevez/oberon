import type { CreateRoundInput, RoundDto, UpdateRoundInput } from '@oberon/contracts';

export interface FormCheckpoint {
  /** Identifica o ponto na tela. */
  key: string;
  /** Presente só nos pontos que já estão salvos. */
  id?: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface RoundForm {
  title: string;
  guardId: string;
  startsOn: string;
  endsOn: string;
  startTime: string;
  endTime: string;
  repeats: boolean;
  weekdays: number[];
  timeZone: string;
  checkpoints: FormCheckpoint[];
}

export const MAX_CHECKPOINTS = 15;
export const RADIUS = { min: 10, max: 200, default: 30 };

export const TIME_ZONES = [
  { id: 'America/Sao_Paulo', label: 'Brasília', preposition: 'de' },
  { id: 'America/Manaus', label: 'Amazonas', preposition: 'do' },
  { id: 'America/Cuiaba', label: 'Mato Grosso', preposition: 'de' },
  { id: 'America/Rio_Branco', label: 'Acre', preposition: 'do' },
  { id: 'America/Noronha', label: 'Fernando de Noronha', preposition: 'de' },
];

export function emptyForm(today: string): RoundForm {
  return {
    title: '',
    guardId: '',
    startsOn: today,
    endsOn: '',
    startTime: '20:00',
    endTime: '22:00',
    repeats: false,
    weekdays: [],
    timeZone: 'America/Sao_Paulo',
    checkpoints: [],
  };
}

export function formOf(round: RoundDto): RoundForm {
  const { endsOn, weekdays, ...schedule } = round.schedule;
  return {
    ...schedule,
    title: round.title,
    guardId: round.guardId,
    endsOn: endsOn ?? '',
    repeats: weekdays.length > 0,
    weekdays,
    checkpoints: round.checkpoints.map((c) => ({ ...c, key: c.id })),
  };
}

export function toCreateInput(form: RoundForm): CreateRoundInput {
  return {
    title: form.title.trim(),
    guardId: form.guardId,
    schedule: {
      startsOn: form.startsOn,
      endsOn: (form.repeats && form.endsOn) || null,
      startTime: form.startTime,
      endTime: form.endTime,
      weekdays: form.repeats ? [...form.weekdays].sort() : [],
      timeZone: form.timeZone,
    },
    checkpoints: form.checkpoints.map(({ id, name, latitude, longitude, radiusMeters }) => ({
      ...(id ? { id } : {}),
      ...(name.trim() ? { name: name.trim() } : {}),
      latitude,
      longitude,
      radiusMeters,
    })),
  };
}

/** A agenda só vai se mudou, porque a API exige que uma agenda nova comece no futuro. */
export function toUpdateInput(round: RoundDto, form: RoundForm): UpdateRoundInput {
  const before = toCreateInput(formOf(round));
  const after = toCreateInput(form);
  const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return {
    ...(isSame(before.title, after.title) ? {} : { title: after.title }),
    ...(isSame(before.guardId, after.guardId) ? {} : { guardId: after.guardId }),
    ...(isSame(before.schedule, after.schedule) ? {} : { schedule: after.schedule }),
    ...(isSame(before.checkpoints, after.checkpoints) ? {} : { checkpoints: after.checkpoints }),
  };
}

export type FormProblems = Partial<Record<keyof RoundForm, string>>;

export function validate(form: RoundForm): FormProblems {
  const problems: FormProblems = {};
  if (!form.title.trim()) problems.title = 'Dê um título para a ronda.';
  if (!form.guardId) problems.guardId = 'Escolha o vigilante.';
  if (!form.startsOn) problems.startsOn = 'Informe a data.';
  if (!form.startTime) problems.startTime = 'Informe o início.';
  if (!form.endTime) problems.endTime = 'Informe o fim.';
  else if (form.startTime === form.endTime) problems.endTime = 'Precisa ser diferente do início.';
  if (form.repeats && form.weekdays.length === 0) problems.weekdays = 'Escolha ao menos um dia.';
  if (form.checkpoints.length === 0) problems.checkpoints = 'Marque ao menos um ponto no mapa.';
  return problems;
}
