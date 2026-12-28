// Durable Object storage as the `Db` the server logic uses, and how a refusal
// travels from an object to the Worker.

import { DomainError, type Db, type SqlValue } from '../src/server/db'

export type Reply<T> = { ok: T } | { error: { code: string; params?: Record<string, unknown> }; status: number }

export function doDb(storage: DurableObjectStorage): Db {
  const sql = storage.sql
  return {
    all: <T,>(q: string, ...p: SqlValue[]) => sql.exec(q, ...p).toArray() as T[],
    run: (q: string, ...p: SqlValue[]) => {
      sql.exec(q, ...p)
    },
    tx: <T,>(fn: () => T): T => storage.transactionSync(fn),
  } as Db
}

const STATUS: Record<string, number> = { notFound: 404, forbidden: 403, notAuthorized: 403, signupsClosed: 403, signupsFull: 403, signedOut: 401, tooManyAttempts: 429, dailyLimit: 429, notEmpty: 409, importNewer: 409, tooLarge: 413 }

export function guard<T>(fn: () => T): Reply<T> {
  try {
    return { ok: fn() }
  } catch (e) {
    if (e instanceof DomainError) return { error: { code: e.code, params: e.params }, status: STATUS[e.code] ?? 400 }
    console.error('object request failed', e instanceof Error ? e.message : 'unknown')
    return { error: { code: 'unexpected' }, status: 500 }
  }
}
