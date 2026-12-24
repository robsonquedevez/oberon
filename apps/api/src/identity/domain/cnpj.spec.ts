import { describe, expect, it } from 'vitest';
import { Cnpj } from './cnpj.js';

describe('Cnpj', () => {
  it('aceita um CNPJ numérico com ou sem máscara e guarda só os caracteres', () => {
    expect(Cnpj.parse('11.222.333/0001-81').value).toBe('11222333000181');
    expect(Cnpj.parse('11222333000181').value).toBe('11222333000181');
  });

  it('aceita o formato alfanumérico, em maiúsculas ou minúsculas', () => {
    expect(Cnpj.parse('12.ABC.345/01DE-35').value).toBe('12ABC34501DE35');
    expect(Cnpj.parse('12abc34501de35').value).toBe('12ABC34501DE35');
  });

  it.each([
    ['dígito verificador errado', '11222333000182'],
    ['curto demais', '1122233300018'],
    ['todos os caracteres iguais', '00000000000000'],
    ['letra no dígito verificador', '12ABC34501DE3A'],
    ['texto solto junto do número', 'CNPJ 11222333000181'],
  ])('recusa CNPJ com %s', (_caso, valor) => {
    expect(() => Cnpj.parse(valor)).toThrow(expect.objectContaining({ code: 'INVALID_CNPJ' }));
  });
});
