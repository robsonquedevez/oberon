import { DomainError } from '../../shared/domain/domain-error.js';

export const executionNotFound = () =>
  new DomainError('not_found', 'EXECUTION_NOT_FOUND', 'Execução não encontrada.');

export const alreadyStarted = () =>
  new DomainError('conflict', 'ALREADY_STARTED', 'Esta ronda já foi iniciada em outro aparelho.');
