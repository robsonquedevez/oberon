import type { AuditLog, TenantStore } from '../application/ports.js';
import type { Database, Transaction } from './database.js';
import { auditEntries } from './schema.js';

export class PostgresTenantStore<Repositories> implements TenantStore<Repositories> {
  constructor(
    private readonly database: Database,
    private readonly repositories: (tx: Transaction, companyId: string) => Repositories,
  ) {}

  run<T>(companyId: string, work: (repositories: Repositories) => Promise<T>): Promise<T> {
    return this.database.asCompany(companyId, (tx) => work(this.repositories(tx, companyId)));
  }
}

export function auditLog(tx: Transaction, companyId: string): AuditLog {
  return {
    record: async (entry) => {
      await tx.insert(auditEntries).values({ ...entry, companyId });
    },
  };
}
