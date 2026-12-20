// Time and points of one task attempt (REQUIREMENTS R04). Pure functions:
// instants are epoch milliseconds (UTC) and durations are milliseconds, so the
// comparisons are exact and nothing is rounded to the seconds on screen.

/** Bumped whenever the scoring rule changes; stored with every evaluation. */
export const RULE_VERSION = 1

/** One period in which the clock of an attempt was running. */
export interface Segment {
  start: number
  /** null while the clock is still running. */
  end: number | null
}

/** Active time T of an attempt at instant `at`: only the running segments count. */
export function activeMs(segments: readonly Segment[], at: number): number {
  let total = 0
  for (const s of segments) {
    const end = Math.min(s.end ?? at, at)
    if (end > s.start) total += end - s.start
  }
  return total
}

/** The instant at which the attempt reaches `targetMs` of active time, if it is running. */
export function instantAtActive(segments: readonly Segment[], targetMs: number, now: number): number | null {
  const open = segments.find((s) => s.end === null)
  if (!open) return null
  const before = activeMs(segments, now)
  return now + (targetMs - before)
}

export const remainingMs = (t: number, d: number): number => Math.max(d - t, 0)
export const overdueMs = (t: number, d: number): number => Math.max(t - d, 0)

/** Number of whole or started duration blocks beyond the deadline: ceil((T − D) / D), 0 when on time. */
export function lateBlocks(t: number, d: number): number {
  if (!(d > 0)) throw new RangeError('duration must be positive')
  if (t <= d) return 0
  return Math.ceil((t - d) / d)
}

/**
 * The proposal shown to the parent: +V on time (T ≤ D), otherwise −V for each
 * duration multiple that was exceeded. At the exact instant of a limit the
 * previous proposal still holds.
 */
export function proposal(t: number, d: number, v: number): number {
  const k = lateBlocks(t, d)
  return k === 0 ? v : -v * k
}

export type Decision = 'approve' | 'reject' | 'neutral'

/**
 * Points of a decision. Approving always gives +V; rejecting takes the base
 * value plus the late extras (at least V); neutral is always zero.
 */
export function pointsFor(decision: Decision, t: number, d: number, v: number): number {
  if (decision === 'approve') return v
  if (decision === 'neutral') return 0
  return -v * Math.max(1, lateBlocks(t, d))
}

/** The decision that matches the proposal, so the parent can confirm it with one tap. */
export const proposedDecision = (t: number, d: number): Decision => (t <= d ? 'approve' : 'reject')

/** Share of the time left, 0..1, used for the colour of the child's bar. */
export const fractionLeft = (t: number, d: number): number => (d > 0 ? remainingMs(t, d) / d : 0)

/** Colour band (UX): green above 50 %, yellow between 20 % and 50 % inclusive, red below 20 %. */
export function band(t: number, d: number): 'green' | 'yellow' | 'red' | 'late' {
  if (t > d) return 'late'
  const f = fractionLeft(t, d)
  if (f > 0.5) return 'green'
  if (f >= 0.2) return 'yellow'
  return 'red'
}
