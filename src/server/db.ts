// The storage the engine needs: synchronous SQL with transactions. The family
// Durable Object provides it over ctx.storage.sql; the tests provide it over
// node:sqlite, so the same SQL runs in both.

export type SqlValue = string | number | null
export type Row = Record<string, SqlValue>

export interface Db {
  all<T extends Row = Row>(sql: string, ...params: SqlValue[]): T[]
  run(sql: string, ...params: SqlValue[]): void
  /** Runs fn atomically: a throw rolls everything back. */
  tx<T>(fn: () => T): T
}

export function one<T extends Row>(db: Db, sql: string, ...params: SqlValue[]): T | null {
  return db.all<T>(sql, ...params)[0] ?? null
}

/** A refusal the client can show: nothing was changed. */
export class DomainError extends Error {
  constructor(
    public code: string,
    public params?: Record<string, string | number | number[]>,
  ) {
    super(code)
  }
}
