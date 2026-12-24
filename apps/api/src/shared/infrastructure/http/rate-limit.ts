import { createHash } from 'node:crypto';
import { type ExecutionContext, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';

const SENSITIVE = 'oberon:sensitive';
const MINUTE = 60_000;

/** Aplica limites mais rígidos a rotas que permitem adivinhar senha ou disparar e-mails. */
export const Sensitive = () => SetMetadata(SENSITIVE, true);

export function rateLimitModule(enabled: boolean) {
  const reflector = new Reflector();
  // O skipIf de cada limite substitui o geral, por isso a chave `enabled` entra aqui também.
  const isSensitive = (context: ExecutionContext) =>
    enabled && reflector.get<boolean | undefined>(SENSITIVE, context.getHandler()) === true;

  return ThrottlerModule.forRoot({
    skipIf: () => !enabled,
    throttlers: [
      { name: 'ip', ttl: MINUTE, limit: 300 },
      {
        name: 'sensitive-ip',
        ttl: MINUTE,
        limit: 30,
        skipIf: (context) => !isSensitive(context),
      },
      {
        // Protege a conta mesmo quando o ataque vem de vários IPs.
        name: 'sensitive-account',
        ttl: 15 * MINUTE,
        limit: 20,
        skipIf: (context) => !isSensitive(context) || accountOf(requestOf(context)) === null,
        getTracker: (request) => accountOf(request as FastifyRequest) ?? '',
      },
    ],
  });
}

function requestOf(context: ExecutionContext): FastifyRequest {
  return context.switchToHttp().getRequest<FastifyRequest>();
}

function accountOf(request: FastifyRequest): string | null {
  const email = (request.body as { email?: unknown } | null | undefined)?.email;
  if (typeof email !== 'string') return null;
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
