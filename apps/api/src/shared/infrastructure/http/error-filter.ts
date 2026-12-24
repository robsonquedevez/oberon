import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ErrorDto } from '@oberon/contracts';
import { ThrottlerException } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { DomainError, type ErrorKind } from '../../domain/domain-error.js';
import { ValidationError } from './zod-pipe.js';

const STATUS: Record<ErrorKind, number> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const { status, body } = this.translate(error);
    void host.switchToHttp().getResponse<FastifyReply>().status(status).send(body);
  }

  private translate(error: unknown): { status: number; body: ErrorDto } {
    if (error instanceof DomainError) {
      return {
        status: STATUS[error.kind],
        body: { code: error.code, message: error.message },
      };
    }
    if (error instanceof ValidationError) {
      return {
        status: 400,
        body: { code: 'VALIDATION', message: 'Confira os dados enviados.', fields: error.fields },
      };
    }
    if (error instanceof ThrottlerException) {
      return {
        status: 429,
        body: { code: 'TOO_MANY_REQUESTS', message: 'Muitas tentativas. Aguarde um pouco.' },
      };
    }

    // Erros do Nest e do Fastify, como rota inexistente, JSON malformado ou corpo grande demais.
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : ((error as { statusCode?: number } | null)?.statusCode ?? 500);
    if (status >= 400 && status < 500) {
      return {
        status,
        body: { code: 'BAD_REQUEST', message: 'Não foi possível atender o pedido.' },
      };
    }

    // A mensagem do Drizzle inclui os parâmetros da consulta, então registramos só a causa.
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    this.logger.error(
      cause instanceof Error ? (cause.stack ?? cause.message) : 'Erro desconhecido',
    );
    return {
      status: 500,
      body: { code: 'INTERNAL', message: 'Algo deu errado. Tente novamente em instantes.' },
    };
  }
}
