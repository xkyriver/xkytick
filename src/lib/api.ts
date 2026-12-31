// HTTP client for the Worker API. Every answer with a server instant feeds
// the clock. Commands carry a unique key, so a retry after a lost answer can
// never apply twice; the server returns the stored result instead.

import type { Command, CommandResult, WireError } from './protocol'
import { sample } from './clock.svelte'
import { noteProblem } from './report'

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public params?: WireError['params'],
  ) {
    super(code)
  }
}

export function uuid(): string {
  // randomUUID needs a secure context; plain http on a LAN address lacks it.
  if (typeof crypto.randomUUID === 'function' && (globalThis as { isSecureContext?: boolean }).isSecureContext) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const p0 = performance.now()
  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('offline', 0)
  }
  const p1 = performance.now()
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    // empty or not JSON
  }
  const d = data as { serverNow?: number; error?: WireError } | null
  if (d && typeof d.serverNow === 'number') sample(d.serverNow, p0, p1)
  if (!res.ok && d?.error) throw new ApiError(d.error.code, res.status, d.error.params)
  if (!res.ok && res.status !== 409) throw new ApiError(res.status === 401 ? 'signedOut' : 'unexpected', res.status)
  return data as T
}

/** Notes the kind of each failure, for a report the parent may choose to send. */
async function noted<T>(answer: Promise<T>): Promise<T> {
  try {
    return await answer
  } catch (e) {
    noteProblem(e)
    throw e
  }
}

export const get = <T>(path: string) => noted(request<T>('GET', path))
export const post = <T>(path: string, body: unknown) => noted(request<T>('POST', path, body))

/**
 * Sends a command. Network failures are retried with the same key; a refusal
 * (conflict, wrong state, validation) is thrown as ApiError with its code.
 */
export async function command(cmd: Command, key = uuid()): Promise<Record<string, unknown>> {
  let last: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await post<CommandResult>('/api/commands', { key, cmd })
      if ('error' in r) {
        noteProblem(r.error)
        throw new ApiError(r.error.code, 409, r.error.params)
      }
      return (r.ok ?? {}) as Record<string, unknown>
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'offline') throw e
      last = e
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
  }
  throw last
}
