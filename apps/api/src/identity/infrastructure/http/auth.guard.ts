import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { unauthenticated } from '../../application/errors.js';
import type { Identity } from '../../application/identity.js';
import type { User } from '../../domain/user.js';
import { IDENTITY } from '../tokens.js';

const PUBLIC = 'oberon:public';
type AuthenticatedRequest = FastifyRequest & { actor?: User };

/** Libera a rota sem login. Toda rota sem esta marca exige autenticação. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Usuário autenticado que faz o pedido. */
export const Actor = createParamDecorator((_: unknown, context: ExecutionContext): User => {
  const { actor } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!actor) throw unauthenticated();
  return actor;
});

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly reflector = new Reflector();

  constructor(@Inject(IDENTITY) private readonly identity: Identity) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get<boolean | undefined>(PUBLIC, context.getHandler())) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw unauthenticated();
    request.actor = await this.identity.identify.execute(token);
    return true;
  }
}
