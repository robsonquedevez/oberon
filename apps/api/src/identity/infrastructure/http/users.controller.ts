import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import {
  changePasswordSchema,
  type InviteUserInput,
  inviteUserSchema,
  listUsersSchema,
  type SessionDto,
  type UpdateUserInput,
  updateUserSchema,
  type UserDto,
  type UserPageDto,
} from '@oberon/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { Sensitive } from '../../../shared/infrastructure/http/rate-limit.js';
import { ZodPipe } from '../../../shared/infrastructure/http/zod-pipe.js';
import type { Identity } from '../../application/identity.js';
import type { User } from '../../domain/user.js';
import { IDENTITY } from '../tokens.js';
import { Actor } from './auth.guard.js';
import { presentSession, presentUser } from './presenters.js';

const idPipe = new ZodPipe(z.uuid());

@Controller('v1')
export class UsersController {
  constructor(@Inject(IDENTITY) private readonly identity: Identity) {}

  @Get('me')
  me(@Actor() actor: User): UserDto {
    return presentUser(actor);
  }

  @Sensitive()
  @Put('me/password')
  async changePassword(
    @Actor() actor: User,
    @Body(new ZodPipe(changePasswordSchema)) body: z.output<typeof changePasswordSchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionDto> {
    const session = await this.identity.changePassword.execute(actor, body);
    return presentSession(session, body.client, reply);
  }

  @Get('users')
  async list(
    @Actor() actor: User,
    @Query(new ZodPipe(listUsersSchema)) query: z.output<typeof listUsersSchema>,
  ): Promise<UserPageDto> {
    const page = await this.identity.listUsers.execute(actor, {
      limit: query.limit,
      cursor: query.cursor ?? null,
    });
    return { users: page.users.map(presentUser), nextCursor: page.nextCursor };
  }

  @Post('users')
  async invite(
    @Actor() actor: User,
    @Body(new ZodPipe(inviteUserSchema)) body: InviteUserInput,
  ): Promise<UserDto> {
    return presentUser(await this.identity.inviteUser.execute(actor, body));
  }

  @Patch('users/:id')
  async update(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(updateUserSchema)) body: UpdateUserInput,
  ): Promise<UserDto> {
    return presentUser(await this.identity.updateUser.execute(actor, id, body));
  }

  @Delete('users/:id')
  @HttpCode(204)
  async deactivate(@Actor() actor: User, @Param('id', idPipe) id: string): Promise<void> {
    await this.identity.deactivateUser.execute(actor, id);
  }
}
