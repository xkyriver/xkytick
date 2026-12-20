// Civil time in the family's IANA zone (initially Europe/Lisbon), with the
// daylight-saving edge cases of A15 and B04. Uses Intl only, so it runs the
// same in the browser, in Node and in the Worker.

export interface LocalParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  /** 1 = Monday … 7 = Sunday */
  weekday: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    })
    formatters.set(zone, f)
  }
  return f
}

const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

export function isValidZone(zone: string): boolean {
  try {
    formatter(zone)
    return true
  } catch {
    return false
  }
}

export function zonedParts(instant: number, zone: string): LocalParts {
  const p: Record<string, string> = {}
  for (const part of formatter(zone).formatToParts(new Date(instant))) p[part.type] = part.value
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    second: Number(p.second),
    weekday: WEEKDAYS[p.weekday] ?? 1,
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** 'YYYY-MM-DD' of an instant in the zone. */
export function localDate(instant: number, zone: string): string {
  const p = zonedParts(instant, zone)
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`
}

/** 'HH:MM' of an instant in the zone. */
export function localTime(instant: number, zone: string): string {
  const p = zonedParts(instant, zone)
  return `${pad(p.hour)}:${pad(p.minute)}`
}

/** Offset of the zone from UTC at an instant, in minutes (Lisbon summer: +60). */
export function offsetMinutes(instant: number, zone: string): number {
  const p = zonedParts(instant, zone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60000)
}

export function parseDate(date: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return null
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { year, month, day }
}

export function parseTime(time: string): { hour: number; minute: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time)
  if (!m) return null
  const [hour, minute] = [Number(m[1]), Number(m[2])]
  return hour < 24 && minute < 60 ? { hour, minute } : null
}

export type Resolution =
  | { kind: 'ok'; instant: number }
  /** The local time is skipped by the clock change (spring forward). */
  | { kind: 'nonexistent' }
  /** The local time happens twice (fall back): the earlier and the later instant. */
  | { kind: 'ambiguous'; options: [number, number] }
  | { kind: 'invalid' }

/** Every instant at which the zone shows this local date and time. */
export function resolveLocal(date: string, time: string, zone: string): Resolution {
  const d = parseDate(date)
  const t = parseTime(time)
  if (!d || !t || !isValidZone(zone)) return { kind: 'invalid' }
  const naive = Date.UTC(d.year, d.month - 1, d.day, t.hour, t.minute)
  const offsets = new Set([-1, 0, 1].map((k) => offsetMinutes(naive + k * 86400_000, zone)))
  const found = new Set<number>()
  for (const o of offsets) {
    const candidate = naive - o * 60000
    const p = zonedParts(candidate, zone)
    if (p.year === d.year && p.month === d.month && p.day === d.day && p.hour === t.hour && p.minute === t.minute) found.add(candidate)
  }
  const list = [...found].sort((a, b) => a - b)
  if (list.length === 0) return { kind: 'nonexistent' }
  if (list.length === 1) return { kind: 'ok', instant: list[0] }
  return { kind: 'ambiguous', options: [list[0], list[list.length - 1]] }
}

export function addDays(date: string, n: number): string {
  const d = parseDate(date)
  if (!d) throw new RangeError(`bad date ${date}`)
  const x = new Date(Date.UTC(d.year, d.month - 1, d.day + n))
  return `${pad(x.getUTCFullYear(), 4)}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`
}

/** First instant of a local day (midnight, or the first existing minute after it). */
export function startOfDay(date: string, zone: string): number {
  for (let h = 0; h < 24; h++) {
    const r = resolveLocal(date, `${pad(h)}:00`, zone)
    if (r.kind === 'ok') return r.instant
    if (r.kind === 'ambiguous') return r.options[0]
  }
  throw new RangeError(`no start of day for ${date} in ${zone}`)
}

export type ResetMode = 'permanent' | 'manual' | 'daily' | 'weekly' | 'monthly'

/**
 * The next automatic period boundary strictly after `after`: the start of the
 * next local day, week (starting on `weekStart`, 1 = Monday) or month.
 * Permanent and manual modes have none.
 */
export function nextBoundary(mode: ResetMode, after: number, zone: string, weekStart = 1): number | null {
  if (mode === 'permanent' || mode === 'manual') return null
  const today = localDate(after, zone)
  let candidate: string
  if (mode === 'daily') candidate = addDays(today, 1)
  else if (mode === 'weekly') {
    const wd = zonedParts(after, zone).weekday
    const ahead = (weekStart - wd + 7) % 7 || 7
    candidate = addDays(today, ahead)
  } else {
    const p = parseDate(today)!
    const y = p.month === 12 ? p.year + 1 : p.year
    const m = p.month === 12 ? 1 : p.month + 1
    candidate = `${pad(y, 4)}-${pad(m)}-01`
  }
  const at = startOfDay(candidate, zone)
  return at > after ? at : nextBoundary(mode, at, zone, weekStart)
}

/** Monday-based ISO-like week key of a local date, for weekly statistics. */
export function weekOf(date: string, weekStart = 1): string {
  const d = parseDate(date)!
  const wd = ((new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() + 6) % 7) + 1
  return addDays(date, -((wd - weekStart + 7) % 7))
}
