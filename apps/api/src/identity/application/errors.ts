import { DomainError } from '../../shared/domain/domain-error.js';

export const companyAlreadyRegistered = () =>
  new DomainError('conflict', 'COMPANY_ALREADY_REGISTERED', 'Já existe um cadastro com esse CNPJ.');

export const emailAlreadyInUse = () =>
  new DomainError('conflict', 'EMAIL_ALREADY_IN_USE', 'Este e-mail já está em uso.');

export const invalidCredentials = () =>
  new DomainError('unauthenticated', 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');

export const unauthenticated = () =>
  new DomainError('unauthenticated', 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');

export const sessionExpired = () =>
  new DomainError('unauthenticated', 'SESSION_EXPIRED', 'Sua sessão terminou. Entre novamente.');

export const invalidLink = () =>
  new DomainError('invalid', 'INVALID_LINK', 'Este link é inválido ou já expirou. Peça um novo.');

export const wrongPassword = () =>
  new DomainError('invalid', 'WRONG_PASSWORD', 'A senha atual não confere.');

export const forbidden = () =>
  new DomainError('forbidden', 'FORBIDDEN', 'Você não tem permissão para fazer isso.');

export const userNotFound = () =>
  new DomainError('not_found', 'USER_NOT_FOUND', 'Usuário não encontrado.');

export const lastAdmin = () =>
  new DomainError(
    'conflict',
    'LAST_ADMIN',
    'A empresa precisa de pelo menos um administrador ativo.',
  );
