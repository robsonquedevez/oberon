import { Body, Controller, Delete, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { type RefreshInput, refreshSchema, type SessionDto, signInSchema } from '@oberon/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { Sensitive } from '../../../shared/infrastructure/http/rate-limit.js';
import { ZodPipe } from '../../../shared/infrastructure/http/zod-pipe.js';
import { sessionExpired } from '../../application/errors.js';
import type { Identity } from '../../application/identity.js';
import { IDENTITY } from '../tokens.js';
import { Public } from './auth.guard.js';
import { clearRefreshCookie, presentSession, refreshCookie } from './presenters.js';

const optionalBody = refreshSchema.nullish().transform((body): RefreshInput => body ?? {});

@Controller('v1/sessions')
export class SessionsController {
  constructor(@Inject(IDENTITY) private readonly identity: Identity) {}

  @Public()
  @Sensitive()
  @Post()
  @HttpCode(200)
  async signIn(
    @Body(new ZodPipe(signInSchema)) body: z.output<typeof signInSchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionDto> {
    return presentSession(await this.identity.signIn.execute(body), body.client, reply);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body(new ZodPipe(optionalBody)) body: RefreshInput,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionDto> {
    const refreshToken = body.refreshToken ?? refreshCookie(request);
    if (!refreshToken) throw sessionExpired();
    const session = await this.identity.refreshSession.execute({ refreshToken });
    return presentSession(session, body.refreshToken ? 'mobile' : 'web', reply);
  }

  @Public()
  @Delete()
  @HttpCode(204)
  async signOut(
    @Body(new ZodPipe(optionalBody)) body: RefreshInput,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    const refreshToken = body.refreshToken ?? refreshCookie(request);
    clearRefreshCookie(reply);
    if (refreshToken) await this.identity.signOut.execute({ refreshToken });
  }
}
