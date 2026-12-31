import { GUARDIAN_IDS } from '../lib/guardians'
import { beforeEach, describe, expect, it } from 'vitest'
import { Directory, PAIR_TRIES, PAIR_WINDOW_MS, SIGNUPS_PER_DAY } from './directory'
import { nodeDb } from './sqlite-node'
import { HOSTED_DAILY, HOSTED_IMPORT_ROWS, LIMITS } from './engine'
import { family } from './testkit'

let now = 0
let db: ReturnType<typeof nodeDb>
let dir: Directory
beforeEach(() => {
  now = Date.UTC(2026, 11, 28, 10)
  db = nodeDb()
  dir = new Directory(db, () => now)
  dir.init()
  dir.init() // starting again changes nothing
})
const register = (sub: string, source = 'home', max = 100) => dir.register(sub, '2026-12-28', source, max)

describe('what is kept only for a while', () => {
  it('goes at its time without a new attempt', () => {
    dir.setOpen(true)
    expect(dir.nextPurge()).toBeNull()
    register('a', 'scrambled-home')
    const signup = now
    now += 60_000
    dir.putCode('ABCD2345', 'f_a', now + 600_000)
    expect(() => dir.findCode('WRONG234', 'scrambled-school')).toThrow('codeInvalid')
    const wrong = now
    const kept = () => [db.all('SELECT * FROM tries').length, db.all('SELECT * FROM codes').length]
    const wake = () => {
      now = dir.nextPurge()!
      dir.purge()
      return now
    }
    expect(kept()).toEqual([2, 1])
    expect(wake()).toBe(wrong + 600_000)
    expect(kept()).toEqual([2, 0])
    expect(wake()).toBe(wrong + PAIR_WINDOW_MS)
    expect(kept()).toEqual([1, 0])
    expect(wake()).toBe(signup + 86_400_000)
    expect(kept()).toEqual([0, 0])
    expect(dir.nextPurge()).toBeNull()
    expect(dir.familyOf('a')).not.toBeNull()
  })
})

describe('registrations', () => {
  it('are closed until the owner opens them, and closing keeps the families already in', () => {
    expect(dir.registrations(5)).toEqual({ open: false, families: 0, max: 5 })
    expect(() => register('a')).toThrow('signupsClosed')
    dir.setOpen(true)
    const family = register('a')
    dir.setOpen(false)
    expect(() => register('b')).toThrow('signupsClosed')
    expect(register('a')).toBe(family)
    expect(dir.familyOf('a')).toBe(family)
    expect(dir.familyOf('b')).toBeNull()
  })

  it('give each account one family of its own, and keep no readable account', () => {
    dir.setOpen(true)
    const [a, b] = [register('google-sub-a'), register('google-sub-b')]
    expect(a).not.toBe(b)
    expect(register('google-sub-a')).toBe(a)
    expect(JSON.stringify(db.all('SELECT * FROM accounts'))).not.toContain('google-sub')
  })

  it('stop at the maximum and make room when a family is erased', () => {
    dir.setOpen(true)
    const first = register('a', 'x', 2)
    register('b', 'y', 2)
    expect(() => register('c', 'z', 2)).toThrow('signupsFull')
    dir.putCode('ABCD2345', first, now + 1000)
    dir.remove(first)
    expect(dir.familyOf('a')).toBeNull()
    expect(() => dir.findCode('ABCD2345', 'x')).toThrow('codeInvalid')
    expect(register('c', 'z', 2)).not.toBe(first)
  })

  it('limit how many families one connection creates in a day', () => {
    dir.setOpen(true)
    for (let i = 0; i < SIGNUPS_PER_DAY; i++) register(`s${i}`)
    expect(() => register('more')).toThrow('tooManyAttempts')
    expect(register('elsewhere', 'other home')).toMatch(/^f_[0-9a-f]{32}$/)
    now += 86_400_001
    expect(register('more')).toMatch(/^f_/)
  })
})

describe('pairing codes', () => {
  it('lead to the family that made them until they expire, and are not readable', () => {
    dir.putCode('ABCD2345', 'f_1', now + 300_000)
    dir.putCode('WXYZ6789', '', now + 300_000) // the installation's own family
    expect(dir.findCode('ABCD2345', 'home')).toBe('f_1')
    expect(dir.findCode('WXYZ6789', 'home')).toBe('')
    expect(JSON.stringify(db.all('SELECT * FROM codes'))).not.toContain('ABCD2345')
    now += 300_000
    expect(() => dir.findCode('ABCD2345', 'home')).toThrow('codeInvalid')
  })

  it('wrong ones block only the connection that tried them, for a while', () => {
    dir.putCode('ABCD2345', 'f_1', now + 2 * PAIR_WINDOW_MS)
    for (let i = 0; i < PAIR_TRIES; i++) expect(() => dir.findCode(`BAD${i}`, 'attacker')).toThrow('codeInvalid')
    expect(() => dir.findCode('ABCD2345', 'attacker')).toThrow('tooManyAttempts')
    expect(dir.findCode('ABCD2345', 'home')).toBe('f_1')
    now += PAIR_WINDOW_MS + 1
    expect(dir.findCode('ABCD2345', 'attacker')).toBe('f_1')
  })
})

describe('limits of one family', () => {
  it('a registered family has a daily limit that starts again the next day; the installation’s own has none', () => {
    const f = family()
    for (let i = 0; i <= HOSTED_DAILY; i++) f.e.countCommand()
    f.e.setHosted()
    for (let i = 0; i < HOSTED_DAILY; i++) f.e.countCommand()
    expect(() => f.e.countCommand()).toThrow('dailyLimit')
    f.jump(86_400_000)
    f.e.countCommand()
  })

  it('a registered family cannot restore an oversized copy, and nothing of it stays', () => {
    const f = family()
    f.e.setHosted()
    const copy = f.e.exportData()
    copy.tables.templates = Array.from({ length: HOSTED_IMPORT_ROWS + 1 }, () => ({}))
    expect(() => f.e.importData(copy)).toThrow('tooLarge')
    expect(f.e.exportData().tables.templates).toEqual([])
  })

  it('profiles in use at a time are limited', () => {
    const f = family()
    for (let i = 0; i < LIMITS.children; i++) f.ok(f.P, { type: 'createChild', guardian: GUARDIAN_IDS[i], opening: 0 })
    expect(f.err(f.P, { type: 'createChild', guardian: 'zaruk', opening: 0 })).toBe('guardianTaken')
  })
})

describe('reads', () => {
  it('those of every screen refresh use an index, so a long history costs no more', () => {
    const { db } = family()
    for (const q of [
      "SELECT * FROM tasks WHERE child_id = 'c' AND state IN ('evaluated', 'cancelled') AND deleted_at IS NULL ORDER BY closed_at DESC LIMIT 1",
      "SELECT COUNT(*) AS n FROM declarations WHERE task_id = 't' AND attempt = 1 AND status = 'applied'",
      "SELECT * FROM schedules WHERE state IN ('pending', 'conflict', 'missed') ORDER BY due_at LIMIT 100",
      'SELECT * FROM notices WHERE dismissed_at IS NULL ORDER BY at DESC LIMIT 30',
    ])
      expect(db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${q}`).map((r) => r.detail).join()).toMatch(/INDEX (tasks_closed|declarations_task|schedules_state|notices_open)/)
  })
})
