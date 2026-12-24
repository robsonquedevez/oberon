export type SqlValue = string | number | null;

/** O pouco que o núcleo precisa do SQLite, para rodar igual no celular e nos testes. */
export interface Db {
  execute(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
}
