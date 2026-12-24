import type { LocalDate } from '../../rounds/domain/calendar.js';
import type { CheckpointCodeRepository, RoundRepository } from '../../rounds/application/ports.js';
import type { TenantStore } from '../../shared/application/ports.js';
import type { Execution, TrackPoint } from '../domain/execution.js';

export interface ExecutionFilter {
  from: LocalDate;
  to: LocalDate;
  roundId?: string | null;
  guardId?: string | null;
}

export interface ExecutionRepository {
  /** Devolve false, sem gravar, se o id ou a ocorrência da ronda já existir. */
  addIfAbsent(execution: Execution): Promise<boolean>;
  update(execution: Execution): Promise<void>;
  findById(id: string): Promise<Execution | null>;
  findByIdForUpdate(id: string): Promise<Execution | null>;
  /** Execuções entre as datas, inclusive. */
  list(filter: ExecutionFilter & { limit: number; after: string | null }): Promise<Execution[]>;
}

export interface TrackRepository {
  /** Pontos já gravados no mesmo instante são ignorados, para que reenviar seja seguro. */
  append(executionId: string, points: readonly TrackPoint[]): Promise<void>;
  read(executionId: string): Promise<TrackPoint[]>;
}

export interface ExecutionRepositories {
  executions: ExecutionRepository;
  tracks: TrackRepository;
  rounds: Pick<RoundRepository, 'findById'>;
  codes: Pick<CheckpointCodeRepository, 'findCheckpoint'>;
}

export type ExecutionStore = TenantStore<ExecutionRepositories>;
