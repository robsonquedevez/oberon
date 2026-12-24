import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import {
  type DefinePasswordInput,
  definePasswordSchema,
  type RegisterCompanyInput,
  registerCompanySchema,
  type RequestPasswordResetInput,
  requestPasswordResetSchema,
} from '@oberon/contracts';
import { Sensitive } from '../../../shared/infrastructure/http/rate-limit.js';
import { ZodPipe } from '../../../shared/infrastructure/http/zod-pipe.js';
import type { Identity } from '../../application/identity.js';
import { IDENTITY } from '../tokens.js';
import { Public } from './auth.guard.js';

@Controller('v1')
export class OnboardingController {
  constructor(@Inject(IDENTITY) private readonly identity: Identity) {}

  @Public()
  @Sensitive()
  @Post('companies')
  @HttpCode(202)
  async register(@Body(new ZodPipe(registerCompanySchema)) body: RegisterCompanyInput) {
    await this.identity.registerCompany.execute(body);
  }

  @Public()
  @Sensitive()
  @Post('password-resets')
  @HttpCode(202)
  async requestReset(
    @Body(new ZodPipe(requestPasswordResetSchema)) body: RequestPasswordResetInput,
  ) {
    await this.identity.requestPasswordReset.execute(body);
  }

  @Public()
  @Sensitive()
  @Post('passwords')
  @HttpCode(204)
  async definePassword(@Body(new ZodPipe(definePasswordSchema)) body: DefinePasswordInput) {
    await this.identity.definePassword.execute(body);
  }
}
