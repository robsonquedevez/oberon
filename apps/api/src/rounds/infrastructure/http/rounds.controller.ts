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
  Query,
} from '@nestjs/common';
import {
  type AgendaDto,
  agendaSchema,
  type CheckpointCodeDto,
  type CheckpointCodeListDto,
  createRoundSchema,
  listRoundsSchema,
  type RoundDto,
  type RoundPageDto,
  updateRoundSchema,
} from '@oberon/contracts';
import { z } from 'zod';
import type { User } from '../../../identity/domain/user.js';
import { Actor } from '../../../identity/infrastructure/http/auth.guard.js';
import { ZodPipe } from '../../../shared/infrastructure/http/zod-pipe.js';
import type { Rounds } from '../../application/rounds.js';
import type { CheckpointCode } from '../../application/ports.js';
import { ROUNDS } from '../tokens.js';
import { presentRound } from './present-round.js';

const idPipe = new ZodPipe(z.uuid());

@Controller('v1')
export class RoundsController {
  constructor(@Inject(ROUNDS) private readonly rounds: Rounds) {}

  @Post('rounds')
  async create(
    @Actor() actor: User,
    @Body(new ZodPipe(createRoundSchema)) body: z.output<typeof createRoundSchema>,
  ): Promise<RoundDto> {
    return presentRound(await this.rounds.create.execute(actor, body));
  }

  @Get('rounds')
  async list(
    @Actor() actor: User,
    @Query(new ZodPipe(listRoundsSchema)) query: z.output<typeof listRoundsSchema>,
  ): Promise<RoundPageDto> {
    const page = await this.rounds.list.execute(actor, {
      guardId: query.guardId ?? null,
      status: query.status,
      limit: query.limit,
      cursor: query.cursor ?? null,
    });
    return { rounds: page.rounds.map(presentRound), nextCursor: page.nextCursor };
  }

  @Get('rounds/:id')
  async get(@Actor() actor: User, @Param('id', idPipe) id: string): Promise<RoundDto> {
    return presentRound(await this.rounds.get.execute(actor, id));
  }

  @Patch('rounds/:id')
  async update(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(updateRoundSchema)) body: z.output<typeof updateRoundSchema>,
  ): Promise<RoundDto> {
    return presentRound(await this.rounds.update.execute(actor, id, body));
  }

  @Delete('rounds/:id')
  @HttpCode(204)
  async cancel(@Actor() actor: User, @Param('id', idPipe) id: string): Promise<void> {
    await this.rounds.cancel.execute(actor, id);
  }

  @Get('rounds/:id/qr-codes')
  async codes(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
  ): Promise<CheckpointCodeListDto> {
    return { codes: (await this.rounds.listCodes.execute(actor, id)).map(presentCode) };
  }

  @Post('rounds/:id/checkpoints/:checkpointId/qr-code')
  async issueCode(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Param('checkpointId', idPipe) checkpointId: string,
  ): Promise<CheckpointCodeDto> {
    return presentCode(await this.rounds.issueCode.execute(actor, id, checkpointId));
  }

  @Get('agenda')
  async agenda(
    @Actor() actor: User,
    @Query(new ZodPipe(agendaSchema)) query: z.output<typeof agendaSchema>,
  ): Promise<AgendaDto> {
    const items = await this.rounds.agenda.execute(actor, {
      date: query.date ?? null,
      guardId: query.guardId ?? null,
    });
    return {
      items: items.map(({ round, occurrence }) => ({
        date: occurrence.date,
        startsAt: occurrence.startsAt.toISOString(),
        endsAt: occurrence.endsAt.toISOString(),
        round: presentRound(round),
      })),
    };
  }
}

const presentCode = ({ checkpointId, code, issuedAt }: CheckpointCode): CheckpointCodeDto => ({
  checkpointId,
  code,
  issuedAt: issuedAt.toISOString(),
});
