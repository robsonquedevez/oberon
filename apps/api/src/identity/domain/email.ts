import { DomainError } from '../../shared/domain/domain-error.js';

export class Email {
  private constructor(readonly value: string) {}

  static parse(input: string): Email {
    const value = input.trim().toLowerCase();
    if (value.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;.]+$/.test(value)) {
      throw new DomainError('invalid', 'INVALID_EMAIL', 'E-mail inválido.');
    }
    return new Email(value);
  }
}
