import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { errors, jwtVerify, SignJWT } from 'jose';
import type {
  AccessTokens,
  Clock,
  PasswordHasher,
  SecretTokens,
  TokenSubject,
} from '../application/ports.js';

export class RandomSecretTokens implements SecretTokens {
  generate() {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  /** SHA-256 basta porque o segredo tem 256 bits aleatórios, ao contrário de uma senha. */
  hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}

export class Argon2PasswordHasher implements PasswordHasher {
  private readonly decoy = this.hash(randomBytes(16).toString('hex'));

  hash(plain: string) {
    return argon2.hash(plain);
  }

  async verify(hash: string | null, plain: string) {
    const matches = await argon2.verify(hash ?? (await this.decoy), plain);
    return hash !== null && matches;
  }
}

const ISSUER = 'oberon-api';
const LIFETIME_MS = 10 * 60 * 1000;

export class JwtAccessTokens implements AccessTokens {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly clock: Clock,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async issue({ userId, companyId }: TokenSubject) {
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + LIFETIME_MS);
    const token = await new SignJWT({ companyId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(ISSUER)
      .setIssuedAt(now)
      .setExpirationTime(expiresAt)
      .sign(this.key);
    return { token, expiresAt };
  }

  async verify(token: string): Promise<TokenSubject | null> {
    try {
      const { payload } = await jwtVerify<{ companyId: string }>(token, this.key, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: ISSUER,
        requiredClaims: ['sub', 'exp', 'companyId'],
        currentDate: this.clock.now(),
      });
      return { userId: payload.sub!, companyId: payload.companyId };
    } catch (error) {
      if (error instanceof errors.JOSEError) return null;
      throw error;
    }
  }
}
