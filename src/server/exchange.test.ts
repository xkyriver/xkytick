// Exchanging points for time, and the library a new family starts with.
import { describe, expect, it } from 'vitest'
import type { LedgerRow } from '../lib/protocol'
import { DomainError } from './db'
import { Engine } from './engine'
import { MIGRATIONS } from './schema'
import { nodeDb } from './sqlite-node'
import { family, MIN, START, teeth } from './testkit'

const DAY = 24 * 60 * MIN
/** Saturday 26 December 2026, 08:00 in Lisbon. */
const SATURDAY = START + 5 * DAY
const five = (points: number) => ({ type: 'exchange', points, minutesPerPoint: 5 }) as const

const restore = (dump: unknown, now: number) => {
  const db = nodeDb()
  const e = new Engine(db, { now: () => now })
  e.init()
  try {
    e.importData(JSON.parse(JSON.stringify(dump)))
    return { e, code: 'ok' }
  } catch (x) {
    return { e, code: (x as DomainError).code }
  }
}

describe('Exchange · points for time', () => {
  it('by default: 5 minutes a point, on Saturday and Sunday only, in the family zone', () => {
    const f = family()
    const { childId, C } = f.addChild('Pip', 9)
    expect(f.childState(C).settings.exchange).toEqual({ enabled: true, minutesPerPoint: 5, days: [6, 7] })
    expect(f.err(C, five(1))).toBe('exchangeDay') // Monday
    f.advanceTo(Date.UTC(2026, 11, 25, 23, 59, 59))
    expect(f.err(C, five(1))).toBe('exchangeDay') // last second of Friday
    f.advanceTo(Date.UTC(2026, 11, 26, 0, 0))
    expect(f.ok(C, five(3))).toMatchObject({ points: 3, minutes: 15, balance: 6 })
    f.advanceTo(Date.UTC(2026, 11, 27, 23, 59, 59))
    expect(f.ok(C, five(1))).toMatchObject({ balance: 5 })
    f.advanceTo(Date.UTC(2026, 11, 28, 0, 0))
    expect(f.err(C, five(1))).toBe('exchangeDay')
    expect(f.e.balance(childId)).toBe(5)
  })

  it('the day is the family day, not the UTC day', () => {
    const f = family({ start: Date.UTC(2026, 6, 3, 22, 30) }) // Friday 23:30 in Lisbon (summer)
    const { C } = f.addChild('Pip', 5)
    expect(f.err(C, five(1))).toBe('exchangeDay')
    f.advance(30 * MIN) // still Friday in UTC, already Saturday in Lisbon
    expect(f.ok(C, five(1)).minutes).toBe(5)
  })

  it('never goes below zero, and refuses odd amounts', () => {
    const f = family({ start: SATURDAY })
    const { childId, C } = f.addChild('Pip', 2)
    for (const points of [0, -1, 1.5, '1', null]) expect(f.err(C, { ...five(1), points } as never)).toBe('valueInvalid')
    expect(f.err(C, five(3))).toBe('notEnoughPoints')
    f.ok(C, five(2))
    expect(f.err(C, five(1))).toBe('notEnoughPoints')
    f.ok(f.P, { type: 'adjust', childId, delta: -4, note: '' })
    expect(f.err(C, five(1))).toBe('notEnoughPoints')
    expect(f.e.balance(childId)).toBe(-4)
  })

  it('a repeated request counts once', () => {
    const f = family({ start: SATURDAY })
    const { childId, C } = f.addChild('Pip', 9)
    const a = f.ok(C, five(2), 'same-exchange')
    expect(f.ok(C, five(2), 'same-exchange')).toEqual(a)
    expect(f.e.balance(childId)).toBe(7)
    expect(f.childState(C).child!.exchanges).toHaveLength(1)
  })

  it('the parent sets availability, rate and days; the child only accepts the rate on screen', () => {
    const f = family()
    const { C } = f.addChild('Pip', 9)
    f.ok(f.P, { type: 'setExchange', enabled: true, minutesPerPoint: 10, days: [3, 1, 1] })
    expect(f.parentState().settings.exchange).toEqual({ enabled: true, minutesPerPoint: 10, days: [1, 3] })
    expect(f.err(C, five(2))).toBe('exchangeChanged')
    expect(f.ok(C, { type: 'exchange', points: 2, minutesPerPoint: 10 })).toMatchObject({ minutes: 20, balance: 7 })
    f.ok(f.P, { type: 'setExchange', enabled: false, minutesPerPoint: 10, days: [1, 3] })
    expect(f.err(C, { type: 'exchange', points: 1, minutesPerPoint: 10 })).toBe('exchangeOff')
    // The past keeps the rate it had.
    expect(f.childState(C).child!.exchanges[0]).toMatchObject({ points: 2, minutes: 20 })
    expect(f.err(f.P, { type: 'setExchange', enabled: true, minutesPerPoint: 5, days: [] })).toBe('daysRequired')
    expect(f.err(f.P, { type: 'setExchange', enabled: true, minutesPerPoint: 0, days: [6] })).toBe('minutesInvalid')
    expect(f.err(f.P, { type: 'setExchange', enabled: true, minutesPerPoint: 5, days: [8] })).toBe('badRequest')
  })

  it('each profile does only its part', () => {
    const f = family({ start: SATURDAY })
    const a = f.addChild('Pip', 9)
    const b = f.addChild('Lia', 9)
    const { exchangeId } = f.ok(a.C, five(2))
    expect(f.err(f.P, five(1))).toBe('forbidden')
    expect(f.err(a.C, { type: 'voidExchange', childId: a.childId, exchangeId })).toBe('forbidden')
    expect(f.err(a.C, { type: 'setExchange', enabled: true, minutesPerPoint: 99, days: [1] })).toBe('forbidden')
    expect(f.err(f.P, { type: 'voidExchange', childId: b.childId, exchangeId })).toBe('wrongChild')
    expect([f.e.balance(a.childId), f.e.balance(b.childId)]).toEqual([7, 9])
    expect(f.childState(b.C).child!.exchanges).toEqual([])
  })

  it('the parent is told, and can undo it once; the ledger shows both lines', () => {
    const f = family({ start: SATURDAY })
    const { childId, C } = f.addChild('Pip', 9)
    const { exchangeId } = f.ok(C, five(3))
    f.flush()
    expect(f.sentKinds(f.P.deviceId)).toEqual(['exchanged'])
    expect(f.parentState().notices).toMatchObject([{ kind: 'exchanged', childId, params: { points: 3, minutes: 15 } }])
    f.ok(f.P, { type: 'voidExchange', childId, exchangeId })
    expect(f.err(f.P, { type: 'voidExchange', childId, exchangeId })).toBe('alreadyVoided')
    expect(f.e.balance(childId)).toBe(9)
    expect(f.parentState().notices).toEqual([])
    expect(f.childState(C).child!.exchanges).toEqual([])
    const line = (r: LedgerRow) => [r.kind, r.delta, r.balanceAfter, r.minutes, r.voided]
    expect(f.e.ledger(C, childId, null).rows.map(line)).toEqual([
      ['void', 3, 9, 15, true],
      ['exchange', -3, 6, 15, true],
      ['opening', 9, 9, null, false],
    ])
  })

  it('undoing one of a closed period leaves today’s balance alone', () => {
    const f = family({ start: SATURDAY })
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 4 })
    const { childId, C } = f.addChild('Pip', 9)
    const { exchangeId } = f.ok(C, five(3))
    f.advance(DAY)
    f.ok(f.P, { type: 'voidExchange', childId, exchangeId })
    expect(f.e.balance(childId)).toBe(4)
    expect(f.e.verifyLedger().every((r) => r.ok)).toBe(true)
    expect(restore(f.e.exportData(), f.now).code).toBe('ok')
  })

  it('goes into the copy, and a copy that does not add up is refused', () => {
    const f = family({ start: SATURDAY })
    const { childId, C } = f.addChild('Pip', 9)
    f.ok(C, five(3))
    const undone = f.ok(C, five(1)).exchangeId
    f.ok(f.P, { type: 'voidExchange', childId, exchangeId: undone })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    const { e, code } = restore(dump, f.now)
    expect([code, e.balance(childId)]).toEqual(['ok', 6])
    expect(restore({ ...dump, tables: { ...dump.tables, exchanges: [] } }, f.now).code).toBe('importInvalid')
    const wrong = structuredClone(dump)
    wrong.tables.exchanges[0].points = 2
    expect(restore(wrong, f.now).code).toBe('importInvalid')
    const { exchanges: _, ...without } = dump.tables
    expect(restore({ ...dump, tables: without }, f.now).code).toBe('importInvalid')
  })
})

describe('Upgrade · a family from before exchanges', () => {
  it('keeps every line and gets the default rules; its old copies still restore', () => {
    const f = family()
    const { childId } = f.addChild('Pip', 5)
    f.ok(f.P, { type: 'adjust', childId, delta: 2, note: 'help' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    delete dump.tables.exchanges
    delete dump.settings.exchange
    dump.schema = 1

    // An installation really at schema 1, with the same rows, opened by this version.
    const db = nodeDb()
    db.run(MIGRATIONS[0])
    db.run("INSERT INTO meta (k, v) VALUES ('schema', '1')")
    db.run('INSERT INTO meta (k, v) VALUES (?, ?)', 'settings', JSON.stringify(dump.settings))
    for (const [table, rows] of Object.entries(dump.tables as Record<string, Record<string, never>[]>))
      for (const row of rows) db.run(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, ...Object.values(row))
    const before = db.all('SELECT * FROM movements ORDER BY child_id, seq')
    const e = new Engine(db, { now: () => f.now })
    e.init()
    expect(db.all('SELECT * FROM movements ORDER BY child_id, seq')).toEqual(before)
    expect([e.balance(childId), e.settings().exchange]).toEqual([7, { enabled: true, minutesPerPoint: 5, days: [6, 7] }])
    expect(db.all("SELECT v FROM meta WHERE k = 'schema'")).toEqual([{ v: String(MIGRATIONS.length) }])

    const old = restore(dump, f.now)
    expect([old.code, old.e.balance(childId)]).toEqual(['ok', 7])
  })
})

describe('Starter library', () => {
  const names = (f: ReturnType<typeof family>) => [f.parentState().templates.map((x) => x.name), f.parentState().routines.map((x) => x.name)]

  it('comes with the first profile, in the parent’s language, and is edited like any entry', () => {
    const f = family()
    expect(names(f)).toEqual([[], []])
    const { childId } = f.addChild()
    const [tasks, routines] = names(f)
    expect(tasks).toHaveLength(6)
    expect(tasks).toContain('Lavar os dentes')
    expect(routines.sort()).toEqual(['Depois da escola', 'Hora de dormir', 'Manhã'])
    const r = f.parentState().routines.find((x) => x.name === 'Manhã')!
    f.ok(f.P, { type: 'saveRoutine', id: r.id, name: 'Manhã', steps: r.steps.slice(0, 2) })
    f.ok(f.P, { type: 'startRoutine', childId, routineId: r.id })
    expect(f.active(childId).run).toMatchObject({ steps: 2 })
    const en = family({ parentLang: 'en-US' })
    en.addChild()
    expect(names(en)[1]).toContain('Bedtime')
  })

  it('does not come back after being removed, nor over a library the parent already made', () => {
    const f = family()
    f.addChild()
    for (const x of f.parentState().templates) f.ok(f.P, { type: 'archiveTemplate', id: x.id })
    f.addChild('Lia')
    expect(names(f)[0]).toEqual([])
    const g = family()
    g.ok(g.P, { type: 'saveTemplate', ...teeth })
    g.addChild()
    expect(names(g)).toEqual([['Brush teeth'], []])
  })

  it('a change of language does not offer the same entries again', () => {
    const f = family({ parentLang: 'en-US' })
    f.addChild()
    f.ok(f.P, { type: 'setLang', lang: 'pt-PT' })
    expect(f.ok(f.P, { type: 'addStarters' }).added).toBe(0)
    expect(names(f)[0]).toHaveLength(6)
  })

  it('follows the parent’s language, but not over a name the parent changed', () => {
    const f = family({ parentLang: 'en-US' })
    const { C, childId } = f.addChild()
    const id = (name: string) => f.parentState().templates.find((x) => x.name === name)!
    const mine = id('Homework')
    f.ok(f.P, { type: 'saveTemplate', id: mine.id, name: 'Maths', icon: mine.icon, durationMs: mine.durationMs, value: mine.value })
    f.ok(f.P, { type: 'startRoutine', childId, routineId: f.parentState().routines.find((x) => x.name === 'Morning')!.id })
    f.ok(C, { type: 'setLang', lang: 'pt-PT' })
    expect(names(f)[0]).toContain('Brush teeth') // a child's choice is for its own screen
    f.ok(f.P, { type: 'setLang', lang: 'pt-PT' })
    expect(names(f)[0].sort()).toEqual(['Arrumar o quarto', 'Lavar os dentes', 'Ler um livro', 'Maths', 'Pôr a mesa', 'Tomar banho'])
    expect(names(f)[1].sort()).toEqual(['Depois da escola', 'Hora de dormir', 'Manhã'])
    expect(f.parentState().routines.find((x) => x.name === 'Manhã')!.steps.map((x) => x.name)).toEqual(['Pequeno-almoço', 'Lavar os dentes', 'Vestir', 'Preparar a mochila'])
    expect(f.active(childId).name).toBe('Breakfast') // what is already under way keeps its name
    f.ok(f.P, { type: 'setLang', lang: 'en-US' })
    expect(names(f)[1].sort()).toEqual(['After school', 'Bedtime', 'Morning'])
  })

  it('a change of language never leaves two entries with the same name', () => {
    const f = family({ parentLang: 'en-US' })
    f.addChild()
    f.ok(f.P, { type: 'saveTemplate', ...teeth, name: 'Lavar os dentes' })
    f.ok(f.P, { type: 'saveRoutine', name: 'manhã', steps: [teeth] })
    f.ok(f.P, { type: 'setLang', lang: 'pt-PT' })
    expect(names(f)[0].filter((x) => /dentes|teeth/i.test(x)).sort()).toEqual(['Brush teeth', 'Lavar os dentes'])
    expect(names(f)[1].sort()).toEqual(['Depois da escola', 'Hora de dormir', 'Morning', 'manhã'])
  })

  it('on request adds only what is missing', () => {
    const f = family()
    f.ok(f.P, { type: 'saveTemplate', name: 'lavar os DENTES', icon: '🦷', durationMs: 2 * MIN, value: 3 })
    const { C } = f.addChild()
    expect(f.err(C, { type: 'addStarters' })).toBe('forbidden')
    expect(f.ok(f.P, { type: 'addStarters' }).added).toBe(8)
    expect(f.ok(f.P, { type: 'addStarters' }).added).toBe(0)
    expect(f.parentState().templates.filter((x) => /dentes/i.test(x.name))).toMatchObject([{ value: 3 }])
  })
})
