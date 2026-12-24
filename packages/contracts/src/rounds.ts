import { z } from 'zod';

const title = z.string().max(120);

export const scheduleSchema = z.strictObject({
  startsOn: z.iso.date(),
  /** Última data, inclusive. Só para rondas repetidas. */
  endsOn: z.iso.date().nullable().default(null),
  startTime: z.string().max(5),
  /** Menor que o início quando a ronda atravessa a meia-noite. */
  endTime: z.string().max(5),
  /** De 0 (domingo) a 6 (sábado). Vazio: a ronda acontece uma vez. */
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  timeZone: z.string().max(60).default('America/Sao_Paulo'),
});
export type ScheduleDto = z.output<typeof scheduleSchema>;

const checkpointInputSchema = z.strictObject({
  /** Envie o id para manter um ponto que já existe. */
  id: z.uuid().optional(),
  name: z.string().max(80).optional(),
  latitude: z.number(),
  longitude: z.number(),
  radiusMeters: z.number().optional(),
});

export const createRoundSchema = z.strictObject({
  title,
  guardId: z.uuid(),
  checkpoints: z.array(checkpointInputSchema).max(100),
  schedule: scheduleSchema,
});
export type CreateRoundInput = z.input<typeof createRoundSchema>;

export const updateRoundSchema = createRoundSchema
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Informe o que deve mudar.');
export type UpdateRoundInput = z.input<typeof updateRoundSchema>;

export const listRoundsSchema = z.strictObject({
  guardId: z.uuid().optional(),
  status: z.enum(['active', 'cancelled']).default('active'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});
export type ListRoundsQuery = z.input<typeof listRoundsSchema>;

export const agendaSchema = z.strictObject({
  /** Sem data, vale o dia de hoje no fuso de cada ronda. */
  date: z.iso.date().optional(),
  guardId: z.uuid().optional(),
});
export type AgendaQuery = z.input<typeof agendaSchema>;

export interface CheckpointDto {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface RoundDto {
  id: string;
  title: string;
  guardId: string;
  status: 'active' | 'cancelled';
  checkpoints: CheckpointDto[];
  schedule: ScheduleDto;
  createdAt: string;
}

export interface RoundPageDto {
  rounds: RoundDto[];
  nextCursor: string | null;
}

export interface AgendaItemDto {
  /** Data local em que esta ocorrência começa. */
  date: string;
  startsAt: string;
  endsAt: string;
  round: RoundDto;
}

export interface AgendaDto {
  items: AgendaItemDto[];
}

/** Todo QR code do Oberon começa assim, para o app recusar na hora um que não seja. */
export const QR_CODE_PREFIX = 'oberon:';

export interface CheckpointCodeDto {
  checkpointId: string;
  /** Conteúdo do QR code, para mostrar e imprimir como está. */
  code: string;
  issuedAt: string;
}

export interface CheckpointCodeListDto {
  /** Só os pontos que já têm código. */
  codes: CheckpointCodeDto[];
}
