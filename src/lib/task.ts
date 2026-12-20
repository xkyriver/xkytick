// Display-side time of a task, with the same rule module as the server.

import { activeMs, band, proposal, remainingMs, overdueMs, lateBlocks } from '../domain/scoring'
import type { TaskView } from './protocol'

/** Active time now: frozen when declared, else the sum of running segments. */
export function liveT(t: TaskView, now: number, localTapAt?: number | null): number {
  if (t.state === 'awaiting' && t.frozenMs !== null) return t.frozenMs
  if (localTapAt) return activeMs(t.segments, localTapAt)
  return activeMs(t.segments, now)
}

export function view(t: TaskView, now: number, localTapAt?: number | null) {
  const T = liveT(t, now, localTapAt)
  const D = t.durationMs
  return {
    T,
    D,
    left: remainingMs(T, D),
    late: overdueMs(T, D),
    blocks: lateBlocks(T, D),
    proposal: proposal(T, D, t.value),
    band: band(T, D),
    fraction: D > 0 ? Math.min(1, remainingMs(T, D) / D) : 0,
  }
}
