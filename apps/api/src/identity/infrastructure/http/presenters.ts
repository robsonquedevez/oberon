import type { SessionDto, UserDto } from '@oberon/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { SignedInSession } from '../../application/session-issuer.js';
import type { User } from '../../domain/user.js';

const COOKIE = 'oberon_refresh';
const COOKIE_PATH = '/v1/sessions';

export function presentUser(user: User): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
  };
}

export function presentSession(
  session: SignedInSession,
  client: 'web' | 'mobile',
  reply: FastifyReply,
): SessionDto {
  void reply.header('cache-control', 'no-store');
  const body = {
    user: presentUser(session.user),
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt.toISOString(),
  };
  if (client === 'mobile') return { ...body, refreshToken: session.refreshToken };

  void reply.setCookie(COOKIE, session.refreshToken, {
    path: COOKIE_PATH,
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    expires: session.refreshTokenExpiresAt,
  });
  return body;
}

export function refreshCookie(request: FastifyRequest): string | undefined {
  return request.cookies[COOKIE];
}

export function clearRefreshCookie(reply: FastifyReply): void {
  void reply.clearCookie(COOKIE, { path: COOKIE_PATH });
}
