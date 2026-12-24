export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

/** Executa o trabalho em uma transação que só enxerga os dados da empresa informada. */
export interface TenantStore<Repositories> {
  run<T>(companyId: string, work: (repositories: Repositories) => Promise<T>): Promise<T>;
}

export interface AuditEntry<Action extends string = string> {
  id: string;
  action: Action;
  actorId: string | null;
  targetId: string;
  at: Date;
}

export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}
