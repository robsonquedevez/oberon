import type { LocalDate } from '../../rounds/domain/calendar.js';
import type { Checkpoint, Round } from '../../rounds/domain/round.js';
import { DomainError } from '../../shared/domain/domain-error.js';
import { distanceInMeters, isPosition, type Position } from './geo.js';

const MINUTE = 60_000;
const EARLY_START = 30 * MINUTE;
/** Folga para celulares com o relógio um pouco adiantado. */
const CLOCK_TOLERANCE = 5 * MINUTE;
/** Se ninguém encerrar, a coleta de localização para depois desse prazo. */
const MAX_OVERTIME = 4 * 60 * MINUTE;
/** Acima disso, a leitura não prova que a pessoa esteve no ponto. */
const MAX_ACCURACY_METERS = 50;

export interface TrackPoint extends Position {
  recordedAt: Date;
  accuracyMeters: number;
  /** O sistema do celular informou que a localização é simulada. */
  mocked: boolean;
}

export interface CheckpointVisit extends Checkpoint {
  visitedAt: Date | null;
}

export type ExecutionStatus = 'in_progress' | 'finished' | 'unfinished';

export interface ExecutionProps {
  id: string;
  companyId: string;
  roundId: string;
  guardId: string;
  /** Data local da ocorrência da ronda. */
  date: LocalDate;
  // Cópia do planejamento, para que editar a ronda não mude o histórico.
  roundTitle: string;
  timeZone: string;
  plannedStart: Date;
  plannedEnd: Date;
  checkpoints: readonly CheckpointVisit[];
  startedAt: Date;
  finishedAt: Date | null;
  /** Quando o servidor soube do início. Bem depois de `startedAt`, indica envio atrasado. */
  receivedAt: Date;
}

/** Imutável: cada mudança devolve uma nova execução. */
export class Execution {
  private constructor(private readonly props: ExecutionProps) {}

  static start(input: {
    id: string;
    round: Round;
    date: LocalDate;
    startedAt: Date;
    now: Date;
  }): Execution {
    const { round, startedAt, now } = input;
    if (round.status === 'cancelled') {
      throw new DomainError('conflict', 'ROUND_CANCELLED', 'Esta ronda foi cancelada.');
    }
    const occurrence = round.schedule.occurrenceOn(input.date);
    if (!occurrence) {
      throw new DomainError('invalid', 'NO_OCCURRENCE', 'Esta ronda não acontece nesse dia.');
    }
    assertClock(startedAt, now);
    const tooEarly = startedAt.getTime() < occurrence.startsAt.getTime() - EARLY_START;
    if (tooEarly || startedAt > occurrence.endsAt) {
      throw new DomainError(
        'invalid',
        'OUTSIDE_ROUND_TIME',
        'A ronda só pode começar de 30 minutos antes do início até o fim previsto.',
      );
    }

    return new Execution({
      id: input.id,
      companyId: round.companyId,
      roundId: round.id,
      guardId: round.guardId,
      date: input.date,
      roundTitle: round.title,
      timeZone: round.schedule.timeZone,
      plannedStart: occurrence.startsAt,
      plannedEnd: occurrence.endsAt,
      checkpoints: round.checkpoints.map((c) => ({ ...c, visitedAt: null })),
      startedAt,
      finishedAt: null,
      receivedAt: now,
    });
  }

  static restore(props: ExecutionProps): Execution {
    return new Execution(props);
  }

  get id() {
    return this.props.id;
  }
  get companyId() {
    return this.props.companyId;
  }
  get roundId() {
    return this.props.roundId;
  }
  get guardId() {
    return this.props.guardId;
  }
  get date() {
    return this.props.date;
  }
  get roundTitle() {
    return this.props.roundTitle;
  }
  get timeZone() {
    return this.props.timeZone;
  }
  get plannedStart() {
    return this.props.plannedStart;
  }
  get plannedEnd() {
    return this.props.plannedEnd;
  }
  get checkpoints() {
    return this.props.checkpoints;
  }
  get startedAt() {
    return this.props.startedAt;
  }
  get finishedAt() {
    return this.props.finishedAt;
  }
  get receivedAt() {
    return this.props.receivedAt;
  }

  get visitedCount(): number {
    return this.checkpoints.filter((c) => c.visitedAt !== null).length;
  }

  get coveragePercent(): number {
    return Math.floor((this.visitedCount / this.checkpoints.length) * 100);
  }

  get durationSeconds(): number | null {
    if (!this.finishedAt) return null;
    return Math.round((this.finishedAt.getTime() - this.startedAt.getTime()) / 1000);
  }

  status(now: Date): ExecutionStatus {
    if (this.finishedAt) return 'finished';
    return now.getTime() > this.collectionLimit ? 'unfinished' : 'in_progress';
  }

  /**
   * Aceita lotes repetidos, atrasados e fora de ordem. Pontos fora do período da ronda são
   * descartados em vez de gerar erro, para que um ponto ruim não trave a fila do celular.
   */
  record(
    points: readonly TrackPoint[],
    now: Date,
  ): { execution: Execution; accepted: TrackPoint[] } {
    const from = this.startedAt.getTime();
    const until = Math.min(
      this.finishedAt?.getTime() ?? this.collectionLimit,
      now.getTime() + CLOCK_TOLERANCE,
    );
    const accepted = points.filter((p) => {
      const time = p.recordedAt.getTime();
      return time >= from && time <= until && isPosition(p);
    });
    const reliable = accepted.filter((p) => !p.mocked && p.accuracyMeters <= MAX_ACCURACY_METERS);

    const checkpoints = this.checkpoints.map((checkpoint) => {
      let { visitedAt } = checkpoint;
      for (const p of reliable) {
        const isEarlier = visitedAt === null || p.recordedAt < visitedAt;
        if (isEarlier && distanceInMeters(p, checkpoint) <= checkpoint.radiusMeters) {
          visitedAt = p.recordedAt;
        }
      }
      return { ...checkpoint, visitedAt };
    });
    return { execution: new Execution({ ...this.props, checkpoints }), accepted };
  }

  finish(finishedAt: Date, now: Date): Execution {
    if (this.finishedAt) return this;
    assertClock(finishedAt, now);
    if (finishedAt < this.startedAt) {
      throw new DomainError('invalid', 'INVALID_FINISH', 'O fim não pode ser antes do início.');
    }
    return new Execution({ ...this.props, finishedAt });
  }

  private get collectionLimit(): number {
    return this.plannedEnd.getTime() + MAX_OVERTIME;
  }
}

function assertClock(time: Date, now: Date): void {
  if (time.getTime() > now.getTime() + CLOCK_TOLERANCE) {
    throw new DomainError(
      'invalid',
      'CLOCK_AHEAD',
      'O relógio do celular está adiantado. Ajuste a data e a hora e tente de novo.',
    );
  }
}
