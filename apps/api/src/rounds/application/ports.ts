import type { Auditor } from '../../shared/application/auditor.js';
import type { AuditLog, TenantStore } from '../../shared/application/ports.js';
import type { LocalDate } from '../domain/calendar.js';
import type { Round, RoundStatus } from '../domain/round.js';

export type RoundAuditAction =
  'round.created' | 'round.updated' | 'round.cancelled' | 'checkpoint_code.issued';
export type RoundAuditor = Auditor<RoundAuditAction>;

export interface RoundRepository {
  add(round: Round): Promise<void>;
  update(round: Round): Promise<void>;
  findById(id: string): Promise<Round | null>;
  findByIdForUpdate(id: string): Promise<Round | null>;
  /** Rondas ativas que podem acontecer entre as datas. Sem `until`, não há limite no futuro. */
  activeBetween(filter: {
    guardId: string | null;
    from: LocalDate;
    until: LocalDate | null;
  }): Promise<Round[]>;
  list(page: {
    guardId: string | null;
    status: RoundStatus;
    limit: number;
    after: string | null;
  }): Promise<Round[]>;
}

export interface GuardDirectory {
  /**
   * Diz se a pessoa pode receber rondas e a bloqueia até o fim da transação, para que
   * duas rondas conflitantes não sejam criadas ao mesmo tempo.
   */
  lockAssignable(userId: string): Promise<boolean>;
}

export interface CheckpointCode {
  checkpointId: string;
  /** Conteúdo do QR code. */
  code: string;
  issuedAt: Date;
}

/** Gera códigos impossíveis de adivinhar. */
export interface CodeGenerator {
  next(): string;
}

export interface CheckpointCodeRepository {
  /** Substitui o código anterior do ponto. */
  save(roundId: string, code: CheckpointCode): Promise<void>;
  ofRound(roundId: string): Promise<CheckpointCode[]>;
  /** Encontra o ponto, em qualquer ronda da empresa. */
  findCheckpoint(code: string): Promise<string | null>;
}

export interface RoundRepositories {
  rounds: RoundRepository;
  codes: CheckpointCodeRepository;
  guards: GuardDirectory;
  audit: AuditLog;
}

export type RoundStore = TenantStore<RoundRepositories>;
