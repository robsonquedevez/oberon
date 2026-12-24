import { DomainError } from '../../shared/domain/domain-error.js';

const MIN_LENGTH = 10;
const MAX_LENGTH = 128;
const COMMON = new Set([
  '1234567890',
  '0123456789',
  '12345678910',
  '123456789a',
  'password123',
  'password1234',
  'qwertyuiop',
  'qwerty12345',
  '1q2w3e4r5t',
  'senha12345',
  'senha123456',
  'mudar12345',
  'brasil2026',
  'oberon12345',
]);

/** Senha nova escolhida pelo usuário. Prioriza comprimento em vez de exigir símbolos. */
export class Password {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
  }

  get value(): string {
    return this.#value;
  }

  static create(input: string, owner: { email: string; name: string }): Password {
    const lower = input.toLowerCase();
    const localPart = owner.email.split('@')[0]?.toLowerCase() ?? '';
    const reason =
      input.length < MIN_LENGTH
        ? `A senha precisa ter pelo menos ${MIN_LENGTH} caracteres.`
        : input.length > MAX_LENGTH
          ? `A senha pode ter no máximo ${MAX_LENGTH} caracteres.`
          : /^(.)\1+$/.test(input) || COMMON.has(lower)
            ? 'Essa senha é muito comum. Escolha outra.'
            : localPart.length >= 4 && lower.includes(localPart)
              ? 'A senha não pode conter seu e-mail.'
              : null;

    if (reason) throw new DomainError('invalid', 'WEAK_PASSWORD', reason);
    return new Password(input);
  }

  toString(): string {
    return '[senha]';
  }

  toJSON(): string {
    return '[senha]';
  }
}
