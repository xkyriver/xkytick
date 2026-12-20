// The child's «Já terminei!» survives a missing network, a server error and a
// closed app: the tap is stored on the device at once (estimated server
// instant, attempt and a unique id) and sent as soon as possible, also after
// reopening. The id is the command key, so repeating the send never applies
// it twice.
//
// A tap leaves the queue only when the server has answered for it: applied,
// repeated, stale (the attempt changed) or a definitive refusal. Network
// failures, timeouts, 5xx and 429 keep it for the next try.

import { ApiError, command } from './api'
import { serverNow } from './clock.svelte'

export interface PendingTap {
  id: string
  taskId: string
  attempt: number
  /** The task's round on screen at the tap; absent in taps stored by older versions. */
  round?: number
  tapAt: number
  /** performance.now() at the tap, valid only within the same page load. */
  perfAt: number
  page: string
  /**
   * Delay reported with the first send and reused on every retry, so the
   * repeated request is identical to the one the server may already have
   * stored under this key. The server still bounds the time with its own
   * clock (|now − tapAt| ≤ 5 s), so a late retry is marked uncertain.
   */
  delayMs?: number | null
}

export type TapOutcome = 'applied' | 'stale' | 'duplicate' | 'pending' | 'refused'

const KEY = 'xkytick.taps'
const PAGE = Math.random().toString(36).slice(2)
const listeners = new Set<() => void>()
const outcomeListeners = new Set<(p: PendingTap, o: TapOutcome) => void>()
let inflight: Promise<void> | null = null
let runs = 0
/** Used when localStorage is unavailable (private mode, full): the tap lives for this page. */
let memory: PendingTap[] | null = null

function load(): PendingTap[] {
  if (memory) return memory
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as PendingTap[]
  } catch {
    return []
  }
}

function save(list: PendingTap[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    memory = null
  } catch {
    memory = list
  }
  listeners.forEach((f) => f())
}

function update(p: PendingTap): void {
  save(load().map((x) => (x.id === p.id ? p : x)))
}

function remove(id: string): void {
  save(load().filter((x) => x.id !== id))
}

export const pendingTaps = (): PendingTap[] => load()

/**
 * Taps the server accepted that the screen may not show yet: the state read
 * after them can fail or lag. The child's screen keeps showing "sent" for
 * them until the state shows the task awaiting (review-01 F4). Memory only:
 * a reload reads the state afresh.
 */
const accepted: PendingTap[] = []
export const acceptedFor = (taskId: string, attempt: number, round: number) =>
  accepted.find((p) => p.taskId === taskId && p.attempt === attempt && p.round === round) ?? null
/** The state now shows the decision request (or another attempt): stop showing these. */
export function forgetAccepted(taskId: string, attempt: number): void {
  for (let i = accepted.length - 1; i >= 0; i--) if (accepted[i].taskId === taskId && accepted[i].attempt === attempt) accepted.splice(i, 1)
}
const sameRound = (p: PendingTap, round: number) => p.round === undefined || p.round === round
export const pendingFor = (taskId: string, attempt: number, round: number) =>
  load().find((p) => p.taskId === taskId && p.attempt === attempt && sameRound(p, round)) ?? null

export function onTapsChange(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

/** Final answers for taps (applied, stale, refused), whoever started the send. */
export function onTapOutcome(f: (p: PendingTap, o: TapOutcome) => void): () => void {
  outcomeListeners.add(f)
  return () => outcomeListeners.delete(f)
}

export function tap(taskId: string, attempt: number, round: number): PendingTap {
  const existing = pendingFor(taskId, attempt, round)
  if (existing) return existing
  const p: PendingTap = {
    id: `tap-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`,
    taskId,
    attempt,
    round,
    tapAt: Math.round(serverNow()),
    perfAt: performance.now(),
    page: PAGE,
  }
  save([...load(), p])
  void flushTaps()
  return p
}

/** Whether a failed send may succeed later (keep the tap) or was answered for good. */
export function isTransient(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true
  return e.code === 'offline' || e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500
}

/**
 * Sends every stored tap, one at a time. Concurrent callers share the same
 * run and resolve when it ends, so awaiting this always waits for the send.
 */
export function flushTaps(): Promise<void> {
  if (inflight) return inflight
  if (load().length === 0) return Promise.resolve()
  // The body waits once before anything else, so `inflight` is set before it
  // can finish: a finished run never stays behind in `inflight`.
  const id = ++runs
  const run: Promise<void> = (async () => {
    await Promise.resolve()
    try {
      for (const stored of load()) {
        let p = stored
        if (p.delayMs === undefined) {
          p = { ...p, delayMs: p.page === PAGE ? Math.round(performance.now() - p.perfAt) : null }
          update(p)
        }
        try {
          // Every retry is the same request: a tap stored without a round is sent without one.
          const r = await command(
            { type: 'declare', taskId: p.taskId, attempt: p.attempt, declarationId: p.id, tapAt: p.tapAt, delayMs: p.delayMs ?? null, ...(p.round === undefined ? {} : { round: p.round }) },
            p.id,
          )
          const o = (r.status as TapOutcome) ?? 'applied'
          if (o === 'applied' || o === 'duplicate') accepted.push(p)
          remove(p.id)
          outcomeListeners.forEach((f) => f(p, o))
        } catch (e) {
          if (isTransient(e)) {
            outcomeListeners.forEach((f) => f(p, 'pending'))
            break // keep this and the following taps; the timer retries
          }
          // A definitive answer (task gone, signed out, refused): nothing more to send.
          remove(p.id)
          outcomeListeners.forEach((f) => f(p, 'refused'))
        }
      }
    } finally {
      if (runs === id) inflight = null
    }
  })()
  inflight = run
  return run
}

setInterval(() => {
  if (load().length) void flushTaps()
}, 5000)
