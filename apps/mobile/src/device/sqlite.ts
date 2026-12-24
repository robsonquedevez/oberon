import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { Db } from '../core/db';

/** Abre o arquivo no primeiro uso. */
export function sqliteDb(name: string): Db {
  let opened: Promise<SQLiteDatabase> | null = null;
  const database = () => (opened ??= openDatabaseAsync(name));
  return {
    execute: async (sql) => (await database()).execAsync(sql),
    run: async (sql, params = []) => void (await (await database()).runAsync(sql, params)),
    all: async <T>(sql: string, params: (string | number | null)[] = []) =>
      (await database()).getAllAsync<T>(sql, params),
  };
}
