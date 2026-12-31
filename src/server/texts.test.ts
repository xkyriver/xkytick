// Nothing in the app is typed freely: what the server refuses, and how a family
// from before the lists (or a restored copy) is converted.
import { describe, expect, it } from 'vitest'
import { NOTES, ROUTINES, searchTasks, SHELF_GROUPS, TASKS, taskDefaults, TASK_GROUPS } from '../lib/catalogue'
import { GUARDIANS, GUARDIAN_IDS } from '../lib/guardians'
import type { ParentState } from '../lib/protocol'
import type { Db } from './db'
import { Engine, type Actor } from './engine'
import { MIGRATIONS } from './schema'
import { nodeDb } from './sqlite-node'
import { family, MIN, START, teeth } from './testkit'

const TYPED = 'Segredo da Maria'

describe('The lists', () => {
  it('have every entry in both languages, with no two sharing a name', () => {
    for (const list of [TASKS, ROUTINES, SHELF_GROUPS, NOTES])
      for (const lang of ['pt-PT', 'en-US'] as const) {
        const all = list.ids.map((id) => list.name(id, lang))
        expect(all.every(Boolean)).toBe(true)
        expect(new Set(all).size).toBe(all.length)
        expect(list.ids.map((id) => list.id(list.name(id, lang)))).toEqual(list.ids)
      }
    expect(TASK_GROUPS.flatMap((g) => g.ids).sort()).toEqual([...TASKS.ids].sort())
    expect(TASKS.ids.every((id) => taskDefaults(id).minutes > 0 && taskDefaults(id).points > 0)).toBe(true)
    expect(TASKS.ids).not.toContain('manual')
  })
  it('accept an id or a name in either language, whatever the case, accents or spaces', () => {
    expect(['teeth', 'Lavar os dentes', ' lavar OS  dentes', 'Brush teeth', 'dentes'].map((x) => TASKS.id(x))).toEqual(Array(5).fill('teeth'))
    expect([TYPED, '', null, 7, 'constructor', '__proto__'].map((x) => TASKS.id(x))).toEqual(Array(6).fill(null))
  })
  it('are searched without accents, by parts of words, in either language and by similar words', () => {
    const find = (q: string, lang: 'pt-PT' | 'en-US' = 'pt-PT') => searchTasks(q, lang)
    for (const q of ['ecrã', 'ECRAS', 'desligar', 'desl ecr', 'telemóvel', 'televisão', 'screens']) expect(find(q)[0]).toBe('screensoff')
    expect(find('noite')).toEqual(expect.arrayContaining(['screensoff', 'calm', 'bedtime']))
    // The name first, then the rest of the category or what is like it.
    expect(find('escola')).toEqual(expect.arrayContaining(['homework', 'bag']))
    expect(find('lavar').slice(0, 5).sort()).toEqual(['dishes', 'face', 'hairwash', 'hands', 'teeth'])
    expect(find('teeth', 'en-US')[0]).toBe('teeth')
    expect(find('missão 12')).toEqual(['mission12'])
    for (const q of ['', '   ', 'xyzzy', '(', '\\']) expect(find(q)).toEqual([])
    expect(TASKS.ids.every((id) => find(TASKS.name(id, 'pt-PT')).includes(id))).toBe(true)
    // A similar word is only for the search: the server does not take it for a task.
    expect(TASKS.id('telemóvel')).toBeNull()
  })
  it('has eight guardians, complete in both languages', () => {
    expect(GUARDIAN_IDS).toHaveLength(8)
    for (const g of GUARDIAN_IDS) for (const lang of ['pt-PT', 'en-US'] as const) expect(Object.values(GUARDIANS[g].text[lang]).every(Boolean)).toBe(true)
  })
})

describe('The server refuses typed text', () => {
  it('in names, notes and reasons, and keeps nothing of it', () => {
    const f = family()
    const { childId } = f.addChild()
    const step = { name: TYPED, durationMs: MIN, value: 1 }
    expect(f.err(f.P, { type: 'createChild', guardian: TYPED as never, opening: 0 })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'createChild', guardian: 'toString' as never, opening: 0 })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'updateChild', childId, guardian: TYPED as never })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'startTask', childId, task: step })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'saveTemplate', ...step })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'schedule', childId, kind: 'task', task: step, date: '2026-12-22', time: '10:00' })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'saveRoutine', name: TYPED, steps: [teeth] })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'saveRoutine', name: 'morning', steps: [step] })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'setShelf', rev: 0, loose: [], groups: [{ id: 'g', name: TYPED, items: [] }] })).toBe('nameInvalid')
    expect(f.err(f.P, { type: 'adjust', childId, delta: 1, note: TYPED })).toBe('noteInvalid')
    // An icon sent by an older app is ignored.
    f.ok(f.P, { type: 'startTask', childId, task: { ...teeth, icon: TYPED } })
    const t = f.active(childId)
    expect(t.icon).toBe('🪥')
    expect(f.err(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve', note: TYPED })).toBe('noteInvalid')
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })
    const v = f.versionOf(t.id)
    expect(f.err(f.P, { type: 'editNote', childId, taskId: t.id, version: v, note: TYPED })).toBe('noteInvalid')
    expect(f.err(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: v, decision: 'reject', reason: TYPED })).toBe('noteInvalid')
    expect(f.err(f.P, { type: 'voidEvaluation', childId, taskId: t.id, version: v, reason: TYPED })).toBe('noteInvalid')
    f.e.parentSignIn('google-sub-parent', TYPED, 'pt-PT')
    f.e.pair(f.ok(f.P, { type: 'createInvite', childId }).code as string, TYPED, 'pt-PT')
    expect(everything(f.db)).not.toMatch(/Maria/i)
  })
  it('gives each child a guardian of their own', () => {
    const f = family()
    const a = f.addChild('zaruk')
    const b = f.addChild('oruna')
    expect(f.err(f.P, { type: 'createChild', guardian: 'zaruk', opening: 0 })).toBe('guardianTaken')
    expect(f.err(f.P, { type: 'updateChild', childId: b.childId, guardian: 'zaruk' })).toBe('guardianTaken')
    f.ok(f.P, { type: 'updateChild', childId: a.childId, guardian: 'zaruk' })
    f.ok(f.P, { type: 'updateChild', childId: a.childId, guardian: 'rebito' })
    f.ok(f.P, { type: 'updateChild', childId: b.childId, guardian: 'zaruk' })
    expect(f.parentState().children.map((c) => [c.guardian, c.nickname])).toEqual([['rebito', 'Rebito'], ['zaruk', 'Zaruk']])
  })
})

/** Every value of every table, to look for something that should not be there. */
const everything = (db: Db) => JSON.stringify(db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => db.all(`SELECT * FROM ${t.name}`)))

/** A family of version 0.8, with what it had typed. */
function old() {
  const f = family()
  const { childId, C } = f.addChild('zaruk', 5)
  f.addChild('mirelva', 0)
  const id = String(f.ok(f.P, { type: 'saveTemplate', name: 'mission1', durationMs: MIN, value: 1 }).templateId)
  f.ok(f.P, { type: 'setShelf', rev: 0, loose: [], groups: [{ id: 'g', name: 'home', items: [`task:${id}`] }] })
  f.ok(f.P, { type: 'saveRoutine', name: 'routine1', steps: [teeth, { ...teeth, name: 'mission1' }] })
  f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: teeth, date: '2026-12-22', time: '10:00' })
  for (const note of ['good', 'talk']) {
    f.ok(f.P, { type: 'startTask', childId, task: teeth })
    f.advance(MIN)
    f.ok(f.P, { type: 'evaluate', taskId: f.active(childId).id, version: f.active(childId).version, decision: 'approve', note })
  }
  const { adjustmentId } = f.ok(f.P, { type: 'adjust', childId, delta: 2, note: 'bonus' })
  f.err(f.P, { type: 'editAdjustment', childId, adjustmentId, revision: 9, delta: 3, note: '' })
  const db = f.db
  const set = (sql: string, ...p: (string | number)[]) => db.run(sql, ...p)
  const typedSteps = JSON.stringify([{ ...teeth, name: 'Lavar os dentes', icon: '🪥' }, { ...teeth, name: TYPED, icon: '👧' }])
  set("UPDATE children SET nickname = 'Maria', avatar = '👧' WHERE id = ?", childId)
  set("UPDATE children SET nickname = 'zaruk', avatar = '🦊' WHERE id <> ?", childId) // someone did type that
  set("UPDATE templates SET name = 'Mochila da Maria', icon = '👧' WHERE id = ?", id)
  set("UPDATE templates SET name = 'Lavar os dentes', icon = '🦷' WHERE name = 'teeth'")
  set("UPDATE routines SET name = 'Rotina da Maria', steps = ? WHERE name = 'routine1'", typedSteps)
  set('UPDATE schedules SET payload = ?', JSON.stringify({ ...teeth, name: 'Mochila da Maria', icon: '👧' }))
  set("UPDATE tasks SET name = ?, icon = '👧' WHERE name = 'teeth'", TYPED)
  set("UPDATE movements SET label = ? WHERE origin LIKE 'task:%'", TYPED)
  for (const [table, column] of [['evaluations', 'note'], ['movements', 'note'], ['adjustments', 'note']]) {
    set(`UPDATE ${table} SET ${column} = 'Boa!' WHERE ${column} = 'good'`)
    set(`UPDATE ${table} SET ${column} = 'A Maria demorou' WHERE ${column} IN ('talk', 'bonus')`)
  }
  set("UPDATE evaluations SET reason = 'A Maria pediu' WHERE note = 'Boa!'")
  set("UPDATE devices SET label = 'Telemóvel da Maria'")
  set("UPDATE notices SET params = ? WHERE kind = 'devicePending'", JSON.stringify({ label: 'Telemóvel da Maria' }))
  set("UPDATE commands SET result = replace(result, '\"bonus\"', '\"A Maria demorou\"')")
  set("UPDATE meta SET v = replace(v, '\"home\"', '\"Coisas da Maria\"') WHERE k = 'settings'")
  db.run('ALTER TABLE routines DROP COLUMN starter')
  set("UPDATE meta SET v = '3' WHERE k = 'schema'")
  return { f, childId, C }
}

function check(e: Engine, P: Actor, childId: string) {
  const s = e.state(P) as ParentState
  expect(s.children.map((c) => c.guardian).sort()).toEqual(['mirelva', 'zaruk'])
  expect(s.children.find((c) => c.id === childId)!.guardian).toBe('mirelva') // the other one keeps theirs
  // The library's own names come first; the same name gets the same mission everywhere.
  expect(s.templates.map((x) => x.name)).toContain('Missão 1')
  expect(s.schedules.map((x) => x.name)).toEqual(['Missão 1'])
  expect(s.routines.find((r) => r.name === 'Rotina 1')!.steps.map((x) => [x.name, x.icon])).toEqual([['Lavar os dentes', '🪥'], ['Missão 2', '⭐']])
  expect(e.history(P, childId).map((x) => [x.name, x.note]).sort()).toEqual([['Missão 2', ''], ['Missão 2', 'Boa!']])
  expect(e.ledger(P, childId, null).rows.map((r) => [r.label, r.delta, r.note, r.balanceAfter]).reverse()).toEqual([
    ['opening', 5, '', 5],
    ['Missão 2', 1, 'Boa!', 6],
    ['Missão 2', 1, '', 7],
    ['manual', 2, '', 9],
  ])
  expect(s.settings.shelf.groups).toMatchObject([{ name: 'Grupo 1', items: [expect.stringMatching(/^task:/)] }])
  expect(e.verifyLedger().every((r) => r.ok)).toBe(true)
}

describe('A family from before the lists', () => {
  it('keeps its points, times and history; what was typed is gone for good', () => {
    const { f, childId } = old()
    expect(everything(f.db)).toMatch(/Maria/)
    const e = new Engine(f.db, { now: () => f.now })
    e.init()
    expect(everything(f.db)).not.toMatch(/Maria|👧|🦊/)
    expect(f.db.all("SELECT v FROM meta WHERE k = 'schema'")).toEqual([{ v: String(MIGRATIONS.length) }])
    check(e, f.P, childId)
    const once = everything(f.db)
    new Engine(f.db, { now: () => f.now }).init()
    expect(everything(f.db)).toBe(once)
  })

  it('is converted the same way when an old copy is restored', () => {
    const { f, childId } = old()
    const copy = JSON.parse(JSON.stringify(f.e.exportData()))
    copy.schema = 3
    expect(JSON.stringify(copy)).toMatch(/Maria/)
    copy.settings.extra = TYPED
    const db = nodeDb()
    const e = new Engine(db, { now: () => f.now })
    e.init()
    e.importData(copy)
    const P: Actor = { deviceId: e.parentSignIn('sub', 'iPhone', 'pt-PT').deviceId, role: 'parent', childId: null }
    check(e, P, childId)
    expect(everything(db)).not.toMatch(/Maria|👧/)
    // Converting a copy that is already converted changes nothing.
    const again = nodeDb()
    const e2 = new Engine(again, { now: () => f.now })
    e2.init()
    e2.importData(JSON.parse(JSON.stringify(e.exportData())))
    expect(e2.exportData()).toEqual(e.exportData())
  })

  it('a copy with a sentence hidden in a technical field is refused', () => {
    const { f } = old()
    for (const [table, column] of [['tasks', 'origin'], ['movements', 'author'], ['tasks', 'emitted'], ['segments', 'end_cause']]) {
      const copy = JSON.parse(JSON.stringify(f.e.exportData()))
      copy.tables[table][0][column] = TYPED
      const e = new Engine(nodeDb(), { now: () => START })
      e.init()
      expect(() => e.importData(copy)).toThrow('importInvalid')
    }
  })

  it('with more names than missions, the rest share the last one', () => {
    const f = family()
    for (let i = 0; i < 40; i++) f.db.run("INSERT INTO templates (id, name, icon, duration_ms, value, version, created_at, updated_at) VALUES (?, ?, 'x', 60000, 1, 1, ?, 0)", `t${i}`, `Coisa ${i}`, i)
    f.db.run('ALTER TABLE routines DROP COLUMN starter')
    f.db.run("UPDATE meta SET v = '3' WHERE k = 'schema'")
    f.e.init()
    const names = f.db.all<{ name: string }>('SELECT name FROM templates ORDER BY created_at').map((x) => x.name)
    expect([names[0], names[29], names[39], new Set(names).size]).toEqual(['mission1', 'mission30', 'mission30', 30])
  })
})
