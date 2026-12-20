// Table tests from REQUIREMENTS R04 and acceptance A02, A03, C09.
import { describe, expect, it } from 'vitest'
import { activeMs, band, lateBlocks, overdueMs, pointsFor, proposal, remainingMs } from './scoring'

const MIN = 60_000
const at = (m: number, s = 0, ms = 0) => m * MIN + s * 1000 + ms

describe('R04 proposal table, D = 10 min, V = 2', () => {
  const rows: [number, number, number][] = [
    // active time, overdue, proposal
    [at(9, 59), 0, 2],
    [at(10), 0, 2],
    [at(10, 1), at(0, 1), -2],
    [at(12), at(2), -2],
    [at(19, 59), at(9, 59), -2],
    [at(20), at(10), -2],
    [at(20, 1), at(10, 1), -4],
    [at(29, 59), at(19, 59), -4],
    [at(30), at(20), -4],
    [at(30, 1), at(20, 1), -6],
  ]
  it.each(rows)('T = %i ms → overdue %i, proposal %i', (t, late, p) => {
    expect(overdueMs(t, at(10))).toBe(late)
    expect(proposal(t, at(10), 2)).toBe(p)
  })
})

describe('A02 · millisecond limits at the deadline', () => {
  it('599 999, 600 000 and 600 001 ms give +2, +2, −2', () => {
    expect([599_999, 600_000, 600_001].map((t) => proposal(t, 600_000, 2))).toEqual([2, 2, -2])
  })
})

describe('A03 · later limits', () => {
  it('around 20 and 30 min with D = 10, V = 2', () => {
    const p = (t: number) => proposal(t, at(10), 2)
    expect([p(at(20) - 1), p(at(20)), p(at(20) + 1)]).toEqual([-2, -2, -4])
    expect([p(at(30) - 1), p(at(30)), p(at(30) + 1)]).toEqual([-4, -4, -6])
  })
  it('D = 5 min, V = 3: −6 at 15 min exactly, −9 one millisecond later', () => {
    expect(proposal(at(15), at(5), 3)).toBe(-6)
    expect(proposal(at(15) + 1, at(5), 3)).toBe(-9)
  })
})

describe('decisions', () => {
  it('approve is +V even late, reject takes the late extras, neutral is zero', () => {
    expect(pointsFor('approve', at(25), at(10), 2)).toBe(2)
    expect(pointsFor('reject', at(4), at(10), 2)).toBe(-2)
    expect(pointsFor('reject', at(25), at(10), 2)).toBe(-4)
    expect(pointsFor('neutral', at(25), at(10), 2)).toBe(0)
  })
  it('refuses a zero duration', () => {
    expect(() => lateBlocks(1, 0)).toThrow()
  })
})

describe('active time', () => {
  it('adds only running segments and ignores pauses', () => {
    const segs = [
      { start: 0, end: at(4) },
      { start: at(14), end: null },
    ]
    expect(activeMs(segs, at(14))).toBe(at(4))
    expect(activeMs(segs, at(17))).toBe(at(7))
    expect(remainingMs(at(7), at(11))).toBe(at(4))
  })
})

describe('C09 · colour bands', () => {
  const d = 100_000
  it('51 % green, 50 % and 20 % yellow, 19 % red, then late', () => {
    expect(band(d - 51_000, d)).toBe('green')
    expect(band(d - 50_000, d)).toBe('yellow')
    expect(band(d - 20_000, d)).toBe('yellow')
    expect(band(d - 19_000, d)).toBe('red')
    expect(band(d, d)).toBe('red')
    expect(band(d + 1, d)).toBe('late')
  })
})
