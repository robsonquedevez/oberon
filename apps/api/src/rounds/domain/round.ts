import { DomainError } from '../../shared/domain/domain-error.js';
import type { Schedule } from './schedule.js';

const MAX_CHECKPOINTS = 15;
const DEFAULT_RADIUS = 30;
// Abaixo de 10 m, o erro normal do GPS de um celular recusaria quem está no lugar certo.
const MIN_RADIUS = 10;
const MAX_RADIUS = 200;

export interface Checkpoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  /** Distância máxima, em metros, para considerar o ponto visitado. */
  radiusMeters: number;
}

export interface CheckpointInput {
  /** Presente quando o ponto já existe na ronda. */
  id?: string | undefined;
  name?: string | undefined;
  latitude: number;
  longitude: number;
  radiusMeters?: number | undefined;
}

export type RoundStatus = 'active' | 'cancelled';

export interface RoundProps {
  id: string;
  companyId: string;
  title: string;
  guardId: string;
  checkpoints: readonly Checkpoint[];
  schedule: Schedule;
  cancelledAt: Date | null;
  createdAt: Date;
}

export interface RoundChanges {
  title?: string | undefined;
  guardId?: string | undefined;
  checkpoints?: readonly CheckpointInput[] | undefined;
  schedule?: Schedule | undefined;
}

/** Imutável: cada mudança devolve uma nova ronda. */
export class Round {
  private constructor(private readonly props: RoundProps) {}

  static plan(input: {
    id: string;
    companyId: string;
    title: string;
    guardId: string;
    checkpoints: readonly CheckpointInput[];
    schedule: Schedule;
    now: Date;
    nextId: () => string;
  }): Round {
    assertStartsLater(input.schedule, input.now);
    return new Round({
      id: input.id,
      companyId: input.companyId,
      title: validTitle(input.title),
      guardId: input.guardId,
      checkpoints: validCheckpoints(input.checkpoints, [], input.nextId),
      schedule: input.schedule,
      cancelledAt: null,
      createdAt: input.now,
    });
  }

  static restore(props: RoundProps): Round {
    return new Round(props);
  }

  get id() {
    return this.props.id;
  }
  get companyId() {
    return this.props.companyId;
  }
  get title() {
    return this.props.title;
  }
  get guardId() {
    return this.props.guardId;
  }
  get checkpoints() {
    return this.props.checkpoints;
  }
  get schedule() {
    return this.props.schedule;
  }
  get cancelledAt() {
    return this.props.cancelledAt;
  }
  get status(): RoundStatus {
    return this.cancelledAt ? 'cancelled' : 'active';
  }
  get createdAt() {
    return this.props.createdAt;
  }

  assertActive(): void {
    if (this.status === 'cancelled') {
      throw new DomainError('conflict', 'ROUND_CANCELLED', 'Esta ronda foi cancelada.');
    }
  }

  edit(changes: RoundChanges, now: Date, nextId: () => string): Round {
    this.assertActive();
    if (changes.schedule) assertStartsLater(changes.schedule, now);
    return new Round({
      ...this.props,
      title: changes.title === undefined ? this.title : validTitle(changes.title),
      guardId: changes.guardId ?? this.guardId,
      checkpoints: changes.checkpoints
        ? validCheckpoints(changes.checkpoints, this.checkpoints, nextId)
        : this.checkpoints,
      schedule: changes.schedule ?? this.schedule,
    });
  }

  cancel(now: Date): Round {
    return new Round({ ...this.props, cancelledAt: this.cancelledAt ?? now });
  }
}

function assertStartsLater(schedule: Schedule, now: Date): void {
  const first = schedule.firstOccurrence();
  if (!first || first.startsAt < now) {
    throw new DomainError('invalid', 'ROUND_IN_THE_PAST', 'A ronda precisa começar no futuro.');
  }
}

function validTitle(input: string): string {
  const title = input.trim();
  if (title.length === 0 || title.length > 120) {
    throw new DomainError('invalid', 'INVALID_TITLE', 'Informe um título com até 120 caracteres.');
  }
  return title;
}

function validCheckpoints(
  inputs: readonly CheckpointInput[],
  current: readonly Checkpoint[],
  nextId: () => string,
): Checkpoint[] {
  if (inputs.length === 0 || inputs.length > MAX_CHECKPOINTS) {
    throw invalidCheckpoints(`Marque de 1 a ${MAX_CHECKPOINTS} pontos no mapa.`);
  }
  // Cada identificador atual pode ser aproveitado uma única vez.
  const reusable = new Set(current.map((c) => c.id));

  return inputs.map((input, index) => {
    const radiusMeters = input.radiusMeters ?? DEFAULT_RADIUS;
    const name = input.name?.trim() || `Ponto ${index + 1}`;
    if (!(Math.abs(input.latitude) <= 90) || !(Math.abs(input.longitude) <= 180)) {
      throw invalidCheckpoints(`As coordenadas de "${name}" são inválidas.`);
    }
    if (!(radiusMeters >= MIN_RADIUS && radiusMeters <= MAX_RADIUS)) {
      throw invalidCheckpoints(`O raio de "${name}" deve ter de ${MIN_RADIUS} a ${MAX_RADIUS} m.`);
    }
    if (name.length > 80) throw invalidCheckpoints('O nome do ponto pode ter até 80 caracteres.');
    const id = input.id && reusable.delete(input.id) ? input.id : nextId();
    return { id, name, latitude: input.latitude, longitude: input.longitude, radiusMeters };
  });
}

function invalidCheckpoints(message: string): DomainError {
  return new DomainError('invalid', 'INVALID_CHECKPOINTS', message);
}
