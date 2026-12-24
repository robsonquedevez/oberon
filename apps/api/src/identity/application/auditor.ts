import type { AuditAction, Clock, IdGenerator, TenantRepositories } from './ports.js';

export class Auditor {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  record(
    { audit }: TenantRepositories,
    action: AuditAction,
    who: { actorId: string | null; targetId: string },
  ): Promise<void> {
    return audit.record({ id: this.ids.next(), action, ...who, at: this.clock.now() });
  }
}
