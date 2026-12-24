import { SignJWT, UnsecuredJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { FakeClock } from '../application/testing/in-memory.js';
import { Argon2PasswordHasher, JwtAccessTokens } from './security.js';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
const subject = { userId: 'u1', companyId: 'c1' };

describe('JwtAccessTokens', () => {
  it('reconhece o próprio token até ele vencer, em 10 minutos', async () => {
    const clock = new FakeClock();
    const tokens = new JwtAccessTokens(SECRET, clock);
    const { token } = await tokens.issue(subject);
    expect(await tokens.verify(token)).toEqual(subject);
    clock.advance(10 * 60 * 1000);
    expect(await tokens.verify(token)).toBeNull();
  });

  it('recusa token de outra chave, sem assinatura ou de outro emissor', async () => {
    const clock = new FakeClock();
    const tokens = new JwtAccessTokens(SECRET, clock);
    const foreign = await new JwtAccessTokens(SECRET.toUpperCase(), clock).issue(subject);
    const unsigned = new UnsecuredJWT({ companyId: 'c1' })
      .setSubject('u1')
      .setIssuer('oberon-api')
      .setAudience('oberon-api')
      .setExpirationTime('10y')
      .encode();
    const otherIssuer = await new SignJWT({ companyId: 'c1' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setIssuer('outro')
      .setAudience('oberon-api')
      .setExpirationTime('10y')
      .sign(new TextEncoder().encode(SECRET));
    for (const token of [foreign.token, unsigned, otherIssuer, 'lixo']) {
      expect(await tokens.verify(token)).toBeNull();
    }
  });
});

describe('Argon2PasswordHasher', () => {
  it('confere a senha certa e recusa a errada ou a conta sem senha', async () => {
    const hasher = new Argon2PasswordHasher();
    const hash = await hasher.hash('cavalo bateria grampo');
    expect(await hasher.verify(hash, 'cavalo bateria grampo')).toBe(true);
    expect(await hasher.verify(hash, 'errada')).toBe(false);
    expect(await hasher.verify(null, 'cavalo bateria grampo')).toBe(false);
  });
});
