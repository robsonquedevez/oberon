import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrateDatabase } from '../../src/shared/infrastructure/migrate-database.js';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
    ownerDatabaseUrl: string;
  }
}

const DATABASE = 'oberon_test';
const API_USER = 'oberon_api_test';

/** Recria o banco de testes, aplica as migrações reais e cria o usuário restrito da API. */
export default async function setup(project: TestProject) {
  const adminUrl =
    process.env['TEST_DATABASE_ADMIN_URL'] ??
    'postgres://postgres:postgres@localhost:5432/postgres';
  const ownerUrl = withDatabase(adminUrl);

  await execute(adminUrl, [
    `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`,
    `CREATE DATABASE ${DATABASE}`,
  ]);
  await migrateDatabase(ownerUrl);
  await execute(adminUrl, [
    `DROP ROLE IF EXISTS ${API_USER}`,
    `CREATE ROLE ${API_USER} LOGIN PASSWORD 'teste' IN ROLE oberon_app`,
  ]);

  const apiUrl = new URL(ownerUrl);
  apiUrl.username = API_USER;
  apiUrl.password = 'teste';
  project.provide('databaseUrl', apiUrl.toString());
  project.provide('ownerDatabaseUrl', ownerUrl);
}

function withDatabase(url: string): string {
  const result = new URL(url);
  result.pathname = `/${DATABASE}`;
  return result.toString();
}

async function execute(connectionString: string, statements: string[]) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}
