import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  type ExecutionDto,
  type ExecutionPageDto,
  finishExecutionSchema,
  listExecutionsSchema,
  manualVisitSchema,
  recordTrackSchema,
  type RoundReportDto,
  roundReportSchema,
  startExecutionSchema,
  type TrackDto,
  type TrackResultDto,
} from '@oberon/contracts';
import { z } from 'zod';
import type { User } from '../../../identity/domain/user.js';
import { Actor } from '../../../identity/infrastructure/http/auth.guard.js';
import { presentRound } from '../../../rounds/infrastructure/http/present-round.js';
import { ZodPipe } from '../../../shared/infrastructure/http/zod-pipe.js';
import type { Executions } from '../../application/executions.js';
import type { Execution } from '../../domain/execution.js';
import { EXECUTIONS } from '../tokens.js';

const idPipe = new ZodPipe(z.uuid());

@Controller('v1')
export class ExecutionsController {
  constructor(@Inject(EXECUTIONS) private readonly executions: Executions) {}

  @Put('executions/:id')
  async start(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(startExecutionSchema)) body: z.output<typeof startExecutionSchema>,
  ): Promise<ExecutionDto> {
    return present(await this.executions.start.execute(actor, { ...body, id }));
  }

  @Post('executions/:id/points')
  @HttpCode(200)
  async record(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(recordTrackSchema)) body: z.output<typeof recordTrackSchema>,
  ): Promise<TrackResultDto> {
    const result = await this.executions.record.execute(actor, id, body.points);
    return { ...result, execution: present(result.execution) };
  }

  @Post('executions/:id/manual-visits')
  @HttpCode(200)
  async confirmByCode(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(manualVisitSchema)) body: z.output<typeof manualVisitSchema>,
  ): Promise<ExecutionDto> {
    return present(await this.executions.confirmByCode.execute(actor, id, body));
  }

  @Post('executions/:id/finish')
  @HttpCode(200)
  async finish(
    @Actor() actor: User,
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(finishExecutionSchema)) body: z.output<typeof finishExecutionSchema>,
  ): Promise<ExecutionDto> {
    return present(await this.executions.finish.execute(actor, id, body.finishedAt));
  }

  @Get('executions')
  async list(
    @Actor() actor: User,
    @Query(new ZodPipe(listExecutionsSchema)) query: z.output<typeof listExecutionsSchema>,
  ): Promise<ExecutionPageDto> {
    const page = await this.executions.list.execute(actor, {
      ...query,
      roundId: query.roundId ?? null,
      guardId: query.guardId ?? null,
      cursor: query.cursor ?? null,
    });
    return { executions: page.executions.map(present), nextCursor: page.nextCursor };
  }

  @Get('executions/:id/track')
  async track(@Actor() actor: User, @Param('id', idPipe) id: string): Promise<TrackDto> {
    const { execution, points } = await this.executions.track.execute(actor, id);
    return {
      execution: present(execution),
      points: points.map((p) => ({ ...p, recordedAt: p.recordedAt.toISOString() })),
    };
  }

  @Get('rounds/:id/report')
  async report(
    @Actor() actor: User,
    @Param('id', idPipe) roundId: string,
    @Query(new ZodPipe(roundReportSchema)) query: z.output<typeof roundReportSchema>,
  ): Promise<RoundReportDto> {
    const report = await this.executions.report.execute(actor, { ...query, roundId });
    return {
      round: presentRound(report.round),
      occurrences: report.occurrences.map((o) => ({
        date: o.date,
        plannedStart: o.plannedStart.toISOString(),
        plannedEnd: o.plannedEnd.toISOString(),
        status: o.status,
        execution: o.execution && present(o.execution),
      })),
      summary: report.summary,
    };
  }
}

function present(e: Execution): ExecutionDto {
  return {
    id: e.id,
    roundId: e.roundId,
    roundTitle: e.roundTitle,
    timeZone: e.timeZone,
    guardId: e.guardId,
    date: e.date,
    status: e.status(new Date()),
    plannedStart: e.plannedStart.toISOString(),
    plannedEnd: e.plannedEnd.toISOString(),
    startedAt: e.startedAt.toISOString(),
    finishedAt: e.finishedAt?.toISOString() ?? null,
    receivedAt: e.receivedAt.toISOString(),
    durationSeconds: e.durationSeconds,
    visitedCount: e.visitedCount,
    manualCount: e.manualCount,
    coveragePercent: e.coveragePercent,
    checkpoints: e.checkpoints.map((c) => ({
      ...c,
      visitedAt: c.visitedAt?.toISOString() ?? null,
    })),
  };
}
