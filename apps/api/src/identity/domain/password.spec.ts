import { describe, expect, it } from 'vitest';
import { Password } from './password.js';

const context = { email: 'ana.souza@empresa.com', name: 'Ana Souza' };

describe('Password', () => {
  it('aceita uma frase longa sem exigir símbolos', () => {
    expect(Password.create('cavalo bateria grampo', context).value).toBe('cavalo bateria grampo');
  });

  it.each([
    ['menos de 10 caracteres', 'abc123xyz'],
    ['mais de 128 caracteres', 'a1'.repeat(65)],
    ['um único caractere repetido', 'aaaaaaaaaaaa'],
    ['uma senha muito comum', '1234567890'],
    ['o nome da conta de e-mail', 'ana.souza2026'],
  ])('recusa senha com %s', (_caso, valor) => {
    expect(() => Password.create(valor, context)).toThrow(
      expect.objectContaining({ code: 'WEAK_PASSWORD' }),
    );
  });

  it('não expõe a senha quando é registrada em log', () => {
    const password = Password.create('cavalo bateria grampo', context);
    expect(JSON.stringify({ password })).not.toContain('cavalo');
    expect(String(password)).not.toContain('cavalo');
  });
});
