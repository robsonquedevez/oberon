import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { startApp, type TestApp } from './support/app.js';

/** Fala direto com o banco usando o usuário da API, como faria uma consulta que esqueceu o filtro. */
describe('isolamento por empresa no banco', () => {
  let t: TestApp;
  let api: pg.Client;

  beforeAll(async () => {
    t = await startApp();
    api = new pg.Client({ connectionString: inject('databaseUrl') });
    await api.connect();
  });
  beforeEach(() => t.reset());
  afterAll(async () => {
    await api.end();
    await t.close();
  });

  async function as<T>(companyId: string | null, work: () => Promise<T>): Promise<T> {
    await api.query('BEGIN');
    try {
      if (companyId) await api.query(`SELECT set_config('app.company_id', $1, true)`, [companyId]);
      return await work();
    } finally {
      await api.query('ROLLBACK');
    }
  }

  async function twoCompanies() {
    for (const name of ['alfa', 'beta'] as const) {
      const guard = await t.guard(await t.company(name), `vigia@${name}.com`);
      await t.owner.query(
        `INSERT INTO rounds (id, company_id, guard_id, title, checkpoints, starts_on, ends_on,
           start_time, end_time, weekdays, time_zone, status, created_at)
         SELECT gen_random_uuid(), company_id, id, 'r', '[]', '2030-01-01', NULL,
           '08:00', '09:00', '{1}', 'UTC', 'active', now() FROM users WHERE id = $1`,
        [guard.id],
      );
      await t.owner.query(
        `WITH e AS (
           INSERT INTO executions (id, company_id, round_id, guard_id, date, round_title, time_zone,
             planned_start, planned_end, checkpoints, started_at, received_at)
           SELECT gen_random_uuid(), company_id, id, guard_id, '2030-01-07', 'r', 'UTC',
             now(), now(), '[]', now(), now() FROM rounds WHERE guard_id = $1
           RETURNING id, company_id)
         INSERT INTO track_points
         SELECT company_id, id, now(), 0, 0, 5, false FROM e`,
        [guard.id],
      );
      await t.owner.query(
        `INSERT INTO checkpoint_codes (company_id, round_id, checkpoint_id, code, issued_at)
         SELECT company_id, id, gen_random_uuid(), id::text, now() FROM rounds WHERE guard_id = $1`,
        [guard.id],
      );
    }
    const { rows } = await t.owner.query('SELECT id, name FROM companies ORDER BY name');
    return { alfa: rows[0].id as string, beta: rows[1].id as string };
  }

  it.each([
    'companies',
    'users',
    'user_tokens',
    'sessions',
    'rounds',
    'executions',
    'track_points',
    'checkpoint_codes',
    'audit_entries',
  ])('sem empresa definida, %s parece vazia; com empresa, mostra só a dela', async (table) => {
    const { alfa } = await twoCompanies();
    const column = table === 'companies' ? 'id' : 'company_id';
    const select = () => api.query(`SELECT DISTINCT ${column} AS company FROM ${table}`);

    expect((await as(null, select)).rows).toEqual([]);
    expect((await as(alfa, select)).rows).toEqual([{ company: alfa }]);
  });

  it('não altera nem cria dados em outra empresa', async () => {
    const { alfa, beta } = await twoCompanies();
    const updated = await as(alfa, () =>
      api.query(`UPDATE users SET role = 'guard' WHERE company_id = $1`, [beta]),
    );
    expect(updated.rowCount).toBe(0);
    await expect(
      as(alfa, () =>
        api.query(
          `INSERT INTO users (id, company_id, name, email, role, status, created_at)
           VALUES (gen_random_uuid(), $1, 'x', 'x@x.com', 'admin', 'active', now())`,
          [beta],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('não apaga registros nem altera a auditoria', async () => {
    const { alfa } = await twoCompanies();
    await expect(as(alfa, () => api.query('DELETE FROM users'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as(alfa, () => api.query(`UPDATE audit_entries SET action = 'x'`)),
    ).rejects.toThrow(/permission denied/);
  });

  it('a API se recusa a iniciar com um usuário que ignora o isolamento', async () => {
    await expect(startApp({ databaseUrl: inject('ownerDatabaseUrl') })).rejects.toThrow(
      /isolamento/,
    );
  });
});
