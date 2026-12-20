// node:sqlite adapter for the tests (and local scripts). Not bundled in the Worker.
import { DatabaseSync } from 'node:sqlite'
import type { Db, Row, SqlValue } from './db'

export function nodeDb(file = ':memory:'): Db & { close(): void } {
  const d = new DatabaseSync(file)
  d.exec('PRAGMA foreign_keys = ON')
  let depth = 0
  return {
    all<T extends Row>(sql: string, ...params: SqlValue[]): T[] {
      return d.prepare(sql).all(...params) as T[]
    },
    run(sql: string, ...params: SqlValue[]): void {
      if (params.length === 0 && sql.includes(';')) d.exec(sql)
      else d.prepare(sql).run(...params)
    },
    tx<T>(fn: () => T): T {
      const name = `sp${depth++}`
      d.exec(`SAVEPOINT ${name}`)
      try {
        const r = fn()
        d.exec(`RELEASE ${name}`)
        return r
      } catch (e) {
        d.exec(`ROLLBACK TO ${name}`)
        d.exec(`RELEASE ${name}`)
        throw e
      } finally {
        depth--
      }
    },
    close: () => d.close(),
  }
}
