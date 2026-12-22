import { localDate, zonedParts } from '../domain/calendar'
import type { ExchangeRules, ExchangeView } from './protocol'

/** Whether today is an exchange day, and the minutes already exchanged today. */
export function exchangeToday(s: { settings: { zone: string; exchange: ExchangeRules }; child: { exchanges: ExchangeView[] } | null }, now: number): { open: boolean; minutes: number } {
  const { zone, exchange } = s.settings
  const today = localDate(now, zone)
  return {
    open: exchange.enabled && exchange.days.includes(zonedParts(now, zone).weekday),
    minutes: (s.child?.exchanges ?? []).filter((x) => localDate(x.at, zone) === today).reduce((sum, x) => sum + x.minutes, 0),
  }
}
