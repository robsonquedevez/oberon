import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export class ValidationError extends Error {
  constructor(readonly fields: { path: string; message: string }[]) {
    super('Dados inválidos.');
  }
}

export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
}
