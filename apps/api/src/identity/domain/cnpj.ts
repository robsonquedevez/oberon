import { DomainError } from '../../shared/domain/domain-error.js';

const FIRST_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const SECOND_WEIGHTS = [6, ...FIRST_WEIGHTS];

/** CNPJ numérico ou alfanumérico (12 letras ou números e 2 dígitos verificadores). */
export class Cnpj {
  private constructor(readonly value: string) {}

  static parse(input: string): Cnpj {
    const value = input.trim().replace(/[./-]/g, '').toUpperCase();
    const wellFormed = /^[0-9A-Z]{12}[0-9]{2}$/.test(value) && !/^(.)\1+$/.test(value);

    if (!wellFormed || value.slice(12) !== checkDigits(value.slice(0, 12))) {
      throw new DomainError('invalid', 'INVALID_CNPJ', 'CNPJ inválido.');
    }
    return new Cnpj(value);
  }
}

function checkDigits(base: string): string {
  const first = checkDigit(base, FIRST_WEIGHTS);
  return first + checkDigit(base + first, SECOND_WEIGHTS);
}

function checkDigit(text: string, weights: number[]): string {
  // Cada caractere vale seu código ASCII menos 48, então "0" vale 0 e "A" vale 17.
  const sum = weights.reduce((total, weight, i) => total + weight * (text.charCodeAt(i) - 48), 0);
  const remainder = sum % 11;
  return String(remainder < 2 ? 0 : 11 - remainder);
}
