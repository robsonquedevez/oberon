import { DomainError } from '../../shared/domain/domain-error.js';

export const roundNotFound = () =>
  new DomainError('not_found', 'ROUND_NOT_FOUND', 'Ronda não encontrada.');

export const checkpointNotFound = () =>
  new DomainError('not_found', 'CHECKPOINT_NOT_FOUND', 'Ponto não encontrado nesta ronda.');

export const guardNotAvailable = () =>
  new DomainError(
    'invalid',
    'GUARD_NOT_AVAILABLE',
    'Escolha um vigilante da empresa que não esteja desativado.',
  );

export const roundConflict = (title: string) =>
  new DomainError(
    'conflict',
    'ROUND_CONFLICT',
    `O vigilante já tem a ronda "${title}" nesse horário.`,
  );
