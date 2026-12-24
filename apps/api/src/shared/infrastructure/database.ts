import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

export type Transaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

@Injectable()
export class Database implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: pg.Pool;
  readonly client: NodePgDatabase;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 15_000,
      idle_in_transaction_session_timeout: 15_000,
    });
    this.pool.on('error', (error) => new Logger(Database.name).error(error.message));
    this.client = drizzle(this.pool);
  }

  /** Superusuário, BYPASSRLS ou dono das tabelas ignoram as políticas, e o isolamento sumiria. */
  async onModuleInit(): Promise<void> {
    const { rows } = await this.pool.query<{ unsafe: boolean }>(`
      SELECT r.rolsuper OR r.rolbypassrls OR EXISTS (
        SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND pg_has_role(current_user, c.relowner, 'USAGE')
      ) AS unsafe
      FROM pg_roles r WHERE r.rolname = current_user`);
    if (rows[0]?.unsafe !== false) {
      await this.pool.end();
      throw new Error(
        'O usuário de DATABASE_URL ignora o isolamento entre empresas. Use um usuário comum, membro de oberon_app.',
      );
    }
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  /** Tudo que roda aqui só enxerga a empresa informada, até a transação terminar. */
  asCompany<T>(companyId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.client.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.company_id', ${companyId}, true)`);
      return work(tx);
    });
  }

  async onApplicationShutdown(): Promise<void> {
    if (!this.pool.ended) await this.pool.end();
  }
}
