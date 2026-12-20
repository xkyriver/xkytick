// Statistics of the first version (REQUIREMENTS R08). Pure: the caller passes
// the valid result of each task once (current revision, not voided), the
// tasks still waiting for a decision and the ledger lines.

import { addDays, localDate, weekOf } from './calendar'
import type { Decision } from './scoring'

export interface ResultRow {
  taskId: string
  /** Template id, or the task name for one-off tasks. */
  key: string
  name: string
  /** Instant the time was fixed (the child's tap, or the parent's evaluation). */
  completedAt: number
  activeMs: number
  durationMs: number
  decision: Decision
}

export interface LedgerPoint {
  at: number
  balanceAfter: number
}

export interface Ratio {
  num: number
  den: number
}

export interface TemplateStat {
  key: string
  name: string
  /** Non-neutral results with a confirmed time. */
  n: number
  avgMs: number
  lateCount: number
  /** Mean lateness among the late ones; null without any. */
  avgLateMs: number | null
}

export interface DayStat {
  date: string
  onTime: Ratio
  approved: Ratio
  neutral: number
  /** Last balance of the day, null on a day without movements. */
  balance: number | null
}

export interface Stats {
  approval: Ratio
  punctuality: Ratio
  neutral: number
  perTemplate: TemplateStat[]
  days: DayStat[]
  weeks: { week: string; onTime: Ratio }[]
  streak: number
}

const ratio = (num: number, den: number): Ratio => ({ num, den })

/** "No data" is shown whenever the denominator is zero. */
export const ratioText = (r: Ratio): string | null => (r.den === 0 ? null : `${r.num}/${r.den}`)

export function computeStats(
  results: readonly ResultRow[],
  pendingCompletedAt: readonly number[],
  ledger: readonly LedgerPoint[],
  zone: string,
  from: string,
  to: string,
): Stats {
  // Every indicator covers only the requested days, in the family's zone.
  const inRange = results.filter((r) => {
    const d = localDate(r.completedAt, zone)
    return d >= from && d <= to
  })
  const counted = inRange.filter((r) => r.decision !== 'neutral')
  const approved = counted.filter((r) => r.decision === 'approve').length
  const onTime = counted.filter((r) => r.activeMs <= r.durationMs).length

  const byKey = new Map<string, ResultRow[]>()
  for (const r of counted) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r])
  const perTemplate: TemplateStat[] = [...byKey.entries()].map(([key, rows]) => {
    const late = rows.filter((r) => r.activeMs > r.durationMs)
    return {
      key,
      name: rows[rows.length - 1].name,
      n: rows.length,
      avgMs: Math.round(rows.reduce((s, r) => s + r.activeMs, 0) / rows.length),
      lateCount: late.length,
      avgLateMs: late.length ? Math.round(late.reduce((s, r) => s + (r.activeMs - r.durationMs), 0) / late.length) : null,
    }
  })
  perTemplate.sort((a, b) => a.name.localeCompare(b.name))

  const dayOf = (at: number) => localDate(at, zone)
  const days: DayStat[] = []
  let lastBalance: number | null = null
  const sortedLedger = [...ledger].sort((a, b) => a.at - b.at)
  let li = 0
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rows = results.filter((r) => dayOf(r.completedAt) === d)
    const nn = rows.filter((r) => r.decision !== 'neutral')
    let moved = false
    while (li < sortedLedger.length && dayOf(sortedLedger[li].at) <= d) {
      if (dayOf(sortedLedger[li].at) === d) moved = true
      lastBalance = sortedLedger[li].balanceAfter
      li++
    }
    days.push({
      date: d,
      onTime: ratio(nn.filter((r) => r.activeMs <= r.durationMs).length, nn.length),
      approved: ratio(nn.filter((r) => r.decision === 'approve').length, nn.length),
      neutral: rows.length - nn.length,
      balance: moved ? lastBalance : null,
    })
  }

  const weeksMap = new Map<string, Ratio>()
  for (const d of days) {
    const w = weekOf(d.date)
    const cur = weeksMap.get(w) ?? ratio(0, 0)
    weeksMap.set(w, ratio(cur.num + d.onTime.num, cur.den + d.onTime.den))
  }

  // Consecutive calendar days, ending today (or yesterday when today has no
  // result yet), with at least one non-neutral evaluation, all approved and
  // nothing pending. An empty day breaks the streak (proposal).
  const pendingDays = new Set(pendingCompletedAt.map(dayOf))
  const good = (d: string) => {
    const nn = counted.filter((r) => dayOf(r.completedAt) === d)
    return nn.length > 0 && nn.every((r) => r.decision === 'approve') && !pendingDays.has(d)
  }
  let streak = 0
  let cursor = to
  if (!good(cursor) && !counted.some((r) => dayOf(r.completedAt) === cursor) && !pendingDays.has(cursor)) cursor = addDays(cursor, -1)
  while (good(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }

  return {
    approval: ratio(approved, counted.length),
    punctuality: ratio(onTime, counted.length),
    neutral: inRange.length - counted.length,
    perTemplate,
    days,
    weeks: [...weeksMap.entries()].map(([week, onTime]) => ({ week, onTime })),
    streak,
  }
}

/** The child's sentence: this week against the previous one, only with data. */
export function weekComparison(days: readonly DayStat[]): { thisWeek: Ratio; lastWeek: Ratio } {
  const last7 = days.slice(-7)
  const prev7 = days.slice(-14, -7)
  const sum = (ds: readonly DayStat[]) => ds.reduce((r, d) => ratio(r.num + d.onTime.num, r.den + d.onTime.den), ratio(0, 0))
  return { thisWeek: sum(last7), lastWeek: sum(prev7) }
}
