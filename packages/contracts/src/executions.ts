import { z } from 'zod';
import type { CheckpointDto, RoundDto } from './rounds.js';

/** Aceita qualquer fuso e entrega um Date. */
const instant = z.iso.datetime({ offset: true }).transform((text) => new Date(text));

/** Quantos pontos o celular pode enviar por vez. */
export const MAX_TRACK_BATCH = 300;

/** A ronda pode começar um pouco antes do horário previsto. */
export const EARLY_START_MINUTES = 30;
/** Se ninguém encerrar a ronda, a coleta de localização para esse tempo depois do fim previsto. */
export const MAX_OVERTIME_HOURS = 4;

export const startExecutionSchema = z.strictObject({
  roundId: z.uuid(),
  /** Data local da ocorrência, como veio na agenda. */
  date: z.iso.date(),
  startedAt: instant,
});
export type StartExecutionInput = z.input<typeof startExecutionSchema>;

export const recordTrackSchema = z.strictObject({
  points: z
    .array(
      z.strictObject({
        recordedAt: instant,
        latitude: z.number(),
        longitude: z.number(),
        accuracyMeters: z.number().nonnegative(),
        /** O Android informa quando a localização vem de um app que a simula. */
        mocked: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(MAX_TRACK_BATCH),
});
export type RecordTrackInput = z.input<typeof recordTrackSchema>;

/** Confirmação de um ponto pela leitura do QR code, quando o GPS não resolve. */
export const manualVisitSchema = z.strictObject({
  /** O texto lido, sem alterar. */
  code: z.string().min(1).max(100),
  visitedAt: instant,
});
export type ManualVisitInput = z.input<typeof manualVisitSchema>;

/** Depois desse prazo, os pontos de GPS são apagados. Execuções e relatórios continuam. */
export const TRACK_RETENTION_DAYS = 90;

export const finishExecutionSchema = z.strictObject({ finishedAt: instant });
export type FinishExecutionInput = z.input<typeof finishExecutionSchema>;

const period = { from: z.iso.date(), to: z.iso.date() };

export const listExecutionsSchema = z.strictObject({
  ...period,
  roundId: z.uuid().optional(),
  guardId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});
export type ListExecutionsQuery = z.input<typeof listExecutionsSchema>;

export const roundReportSchema = z.strictObject(period);
export type RoundReportQuery = z.input<typeof roundReportSchema>;

export interface ExecutionDto {
  id: string;
  roundId: string;
  roundTitle: string;
  guardId: string;
  date: string;
  /** Fuso da ronda, para mostrar os horários como foram planejados. */
  timeZone: string;
  /** `unfinished`: passou do prazo e o vigilante não encerrou. */
  status: 'in_progress' | 'finished' | 'unfinished';
  plannedStart: string;
  plannedEnd: string;
  startedAt: string;
  finishedAt: string | null;
  /** Quando o servidor recebeu o início. Bem depois de `startedAt`, indica envio atrasado. */
  receivedAt: string;
  durationSeconds: number | null;
  visitedCount: number;
  /** Dos visitados, quantos foram confirmados só pelo QR code. */
  manualCount: number;
  coveragePercent: number;
  checkpoints: (CheckpointDto & {
    visitedAt: string | null;
    /** `manual`: pelo QR code. Se o GPS também confirmar, vale `gps`. */
    visitMethod: 'gps' | 'manual' | null;
  })[];
}

export interface ExecutionPageDto {
  executions: ExecutionDto[];
  nextCursor: string | null;
}

export interface TrackResultDto {
  /** Pontos válidos, inclusive os que já tinham sido enviados. */
  accepted: number;
  /** Pontos fora do período da ronda ou inválidos. Não reenvie. */
  ignored: number;
  execution: ExecutionDto;
}

export interface TrackPointDto {
  recordedAt: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  mocked: boolean;
}

export interface TrackDto {
  execution: ExecutionDto;
  points: TrackPointDto[];
}

export interface RoundReportDto {
  round: RoundDto;
  occurrences: {
    date: string;
    plannedStart: string;
    plannedEnd: string;
    /** `missed`: ninguém começou. `pending`: ainda pode ser feita. */
    status: ExecutionDto['status'] | 'missed' | 'pending';
    execution: ExecutionDto | null;
  }[];
  summary: {
    planned: number;
    executed: number;
    missed: number;
    averageCoveragePercent: number | null;
  };
}
