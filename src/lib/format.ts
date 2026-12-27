// Display helpers. Times are shown in the family zone; the comparisons that
// decide points never use these rounded values.

import { locale } from './i18n/index.svelte'

/** 06:42 or 1:02:03, floored to whole seconds (never rounds a running clock up). */
/** Remaining time, rounded up to the second: "00:57 left" and "00:03 gone" add up to the duration. */
export function clockUp(ms: number): string {
  return clock(Math.ceil(Math.max(0, ms) / 1000) * 1000)
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export const minutes = (ms: number) => {
  const m = ms / 60000
  return Number.isInteger(m) ? String(m) : m.toFixed(1)
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

export function timeOfDay(instant: number, zone: string): string {
  return new Intl.DateTimeFormat(locale(), { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant)
}

export function timeWithSeconds(instant: number, zone: string): string {
  return new Intl.DateTimeFormat(locale(), { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(instant)
}

export function dateTime(instant: number, zone: string): string {
  return new Intl.DateTimeFormat(locale(), { timeZone: zone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant)
}

/** Day, month and year of a YYYY-MM-DD date. */
export function fullDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', dateStyle: 'medium' }).format(Date.UTC(y, m - 1, d))
}

export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', weekday: 'short', day: 'numeric' }).format(Date.UTC(y, m - 1, d))
}

/** Weekday (three letters) and day number, for narrow columns. */
export function dayShort(date: string): [weekday: string, day: number] {
  const [y, m, d] = date.split('-').map(Number)
  const name = new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', weekday: 'short' }).format(Date.UTC(y, m - 1, d))
  return [name.slice(0, 3), d]
}

export function offsetLabel(instant: number, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(instant)
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? ''
}

/** Name of a day of the week, 1 = Monday … 7 = Sunday (21 December 2026 is a Monday). */
export function weekday(d: number): string {
  return new Intl.DateTimeFormat(locale(), { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 20 + d))
}

/** «sábado e domingo» */
export function weekdays(days: number[]): string {
  return new Intl.ListFormat(locale(), { type: 'conjunction' }).format(days.map(weekday))
}

/** Whole minutes as people say them: «45 min», «1 h», «1 h 15 min». */
export function duration(mins: number): string {
  const [h, m] = [Math.floor(mins / 60), mins % 60]
  return [h ? `${h}\u00a0h` : '', m || !h ? `${m}\u00a0min` : ''].filter(Boolean).join('\u00a0')
}
