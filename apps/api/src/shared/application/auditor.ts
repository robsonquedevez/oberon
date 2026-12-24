import type { AuditLog, Clock, IdGenerator } from './ports.js';

export class Auditor<Action extends string> {
  constructor(
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  record(
    { audit }: { audit: AuditLog },
    action: Action,
    who: { actorId: string | null; targetId: string },
  ): Promise<void> {
    return audit.record({ id: this.ids.next(), action, ...who, at: this.clock.now() });
  }
}
