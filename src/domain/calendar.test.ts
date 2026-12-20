// Civil time in Europe/Lisbon, including the clock changes of A15 and B04.
import { describe, expect, it } from 'vitest'
import { localDate, localTime, nextBoundary, resolveLocal, startOfDay, weekOf } from './calendar'

const Z = 'Europe/Lisbon'

describe('A15 · scheduling across Lisbon clock changes', () => {
  it('a normal time resolves to one instant', () => {
    const r = resolveLocal('2026-12-21', '08:00', Z)
    expect(r).toEqual({ kind: 'ok', instant: Date.UTC(2026, 11, 21, 8, 0) })
  })
  it('01:30 on 29 March 2026 does not exist (01:00 → 02:00)', () => {
    expect(resolveLocal('2026-03-29', '01:30', Z).kind).toBe('nonexistent')
  })
  it('01:30 on 25 October 2026 happens twice', () => {
    const r = resolveLocal('2026-10-25', '01:30', Z)
    expect(r.kind).toBe('ambiguous')
    if (r.kind === 'ambiguous') {
      expect(r.options).toEqual([Date.UTC(2026, 9, 25, 0, 30), Date.UTC(2026, 9, 25, 1, 30)])
      expect(r.options.map((i) => localTime(i, Z))).toEqual(['01:30', '01:30'])
    }
  })
  it('rejects invalid dates and zones', () => {
    expect(resolveLocal('2026-02-30', '08:00', Z).kind).toBe('invalid')
    expect(resolveLocal('2026-02-10', '24:00', Z).kind).toBe('invalid')
    expect(resolveLocal('2026-02-10', '08:00', 'Mars/Base').kind).toBe('invalid')
  })
})

describe('B04 · period boundaries', () => {
  it('daily boundary is the next local midnight, also across the March change', () => {
    const after = Date.UTC(2026, 2, 28, 23, 30) // 23:30 WET on 28 March
    expect(nextBoundary('daily', after, Z)).toBe(Date.UTC(2026, 2, 29, 0, 0))
    const after2 = Date.UTC(2026, 2, 29, 12, 0)
    expect(nextBoundary('daily', after2, Z)).toBe(Date.UTC(2026, 2, 29, 23, 0)) // 00:00 WEST
  })
  it('weekly boundary is Monday 00:00', () => {
    const wed = Date.UTC(2026, 11, 16, 10) // Wednesday
    expect(localDate(nextBoundary('weekly', wed, Z)!, Z)).toBe('2026-12-21')
    const mondayMidnight = startOfDay('2026-12-21', Z)
    expect(nextBoundary('weekly', mondayMidnight, Z)).toBe(startOfDay('2026-12-28', Z))
  })
  it('monthly boundary is the first day of the next month', () => {
    expect(nextBoundary('monthly', Date.UTC(2026, 11, 19), Z)).toBe(startOfDay('2027-01-01', Z))
    expect(nextBoundary('monthly', Date.UTC(2026, 9, 10), Z)).toBe(Date.UTC(2026, 10, 1, 0, 0))
  })
  it('permanent and manual have no automatic boundary', () => {
    expect(nextBoundary('permanent', 0, Z)).toBeNull()
    expect(nextBoundary('manual', 0, Z)).toBeNull()
  })
  it('week key starts on Monday', () => {
    expect(weekOf('2026-12-20')).toBe('2026-12-14')
    expect(weekOf('2026-12-21')).toBe('2026-12-21')
  })
})
