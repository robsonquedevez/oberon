import { describe, expect, it } from 'vitest';
import { Email } from './email.js';

describe('Email', () => {
  it('ignora espaços nas pontas e diferença de maiúsculas', () => {
    expect(Email.parse('  Ana@Empresa.com ').value).toBe('ana@empresa.com');
  });

  it.each([
    '',
    'ana',
    'ana@',
    '@empresa.com',
    'ana@empresa',
    'a b@empresa.com',
    'ana@empresa.com\nBcc: x@y.com',
  ])('recusa %j', (valor) => {
    expect(() => Email.parse(valor)).toThrow(expect.objectContaining({ code: 'INVALID_EMAIL' }));
  });
});
