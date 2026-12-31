// The library's two boards: what is in use and what is not, tasks and routines,
// and which routines are the app's own.
import { describe, expect, it } from 'vitest'
import { ROUTINES, TASKS } from '../lib/catalogue'
import type { ParentState } from '../lib/protocol'
import { APP_ROUTINES, appRoutine, FIRST_ROUTINES } from '../lib/starters'
import { Engine, LIMITS } from './engine'
import { nodeDb } from './sqlite-node'
import { family, MIN, teeth } from './testkit'

const setup = () => {
  const f = family()
  const { childId, C } = f.addChild()
  const s = () => f.parentState()
  const task = (name: string) => s().templates.find((x) => x.name === name)
  const routine = (name: string) => s().routines.find((x) => x.name === name)
  return { f, childId, C, s, task, routine }
}

describe('Library · tasks', () => {
  it('a task set aside comes back as the family had it; one never used, as in the catalogue', () => {
    const { f, s, task } = setup()
    const t = task('Lavar os dentes')!
    f.ok(f.P, { type: 'saveTemplate', id: t.id, name: 'teeth', durationMs: 4 * MIN, value: 5 })
    f.ok(f.P, { type: 'archiveTemplate', id: t.id })
    expect(task('Lavar os dentes')).toBeUndefined()
    expect(s().unused.templates).toMatchObject([{ name: 'Lavar os dentes', durationMs: 4 * MIN, value: 5 }])
    expect(f.ok(f.P, { type: 'useTemplate', name: 'teeth' }).templateId).toBe(t.id)
    expect(task('Lavar os dentes')).toMatchObject({ id: t.id, durationMs: 4 * MIN, value: 5 })
    expect(s().unused.templates).toEqual([])
    f.ok(f.P, { type: 'useTemplate', name: 'bed' })
    expect(task('Fazer a cama')).toMatchObject({ durationMs: 5 * MIN, value: 1 })
    // Pressed twice, or on two devices: there once.
    f.ok(f.P, { type: 'useTemplate', name: 'bed' })
    expect(s().templates.filter((x) => x.name === 'Fazer a cama')).toHaveLength(1)
  })
  it('of a task set aside twice only the last is offered, and none while another is in use', () => {
    const { f, s, task } = setup()
    f.ok(f.P, { type: 'archiveTemplate', id: task('Lavar os dentes')!.id })
    f.advance(MIN)
    const other = String(f.ok(f.P, { type: 'saveTemplate', ...teeth, value: 9 }).templateId)
    expect(s().unused.templates).toEqual([])
    f.ok(f.P, { type: 'archiveTemplate', id: other })
    expect(s().unused.templates.map((x) => x.value)).toEqual([9])
  })
  it('setting aside touches neither routines, schedules nor history', () => {
    const { f, childId, s, task, routine } = setup()
    f.ok(f.P, { type: 'schedule', childId, kind: 'routine', routineId: routine('Manhã')!.id, date: '2026-12-22', time: '10:00' })
    f.ok(f.P, { type: 'startTask', childId, task: { ...teeth, templateId: task('Lavar os dentes')!.id } })
    f.ok(f.P, { type: 'evaluate', taskId: f.active(childId).id, version: f.active(childId).version, decision: 'approve' })
    const before = [f.e.history(f.P, childId), f.e.ledger(f.P, childId, null), s().schedules]
    f.ok(f.P, { type: 'archiveTemplate', id: task('Lavar os dentes')!.id })
    f.ok(f.P, { type: 'archiveRoutine', id: routine('Manhã')!.id })
    expect([f.e.history(f.P, childId), f.e.ledger(f.P, childId, null), s().schedules]).toEqual(before)
    expect(routine('Hora de dormir')!.steps.map((x) => x.name)).toContain('Lavar os dentes')
  })
})

describe('Library · routines', () => {
  it('the app’s routines are complete, and a family starts with three of them', () => {
    for (const id of APP_ROUTINES) {
      expect(ROUTINES.id(id)).toBe(id)
      expect(appRoutine(id)!.every((x) => TASKS.id(x.name) === x.name)).toBe(true)
    }
    expect([appRoutine('toString'), appRoutine(null)]).toEqual([null, null])
    const { s } = setup()
    expect(s().routines.map((r) => [r.starter, r.changed]).sort()).toEqual(FIRST_ROUTINES.map((id) => [id, false]).sort())
  })
  it('an app routine is there once, shows when it was changed, and goes back to the original', () => {
    const { f, s, routine } = setup()
    const id = f.ok(f.P, { type: 'useRoutine', starter: 'weekend' }).routineId
    expect(f.ok(f.P, { type: 'useRoutine', starter: 'weekend' }).routineId).toBe(id)
    const r = routine('Fim de semana')!
    expect(r).toMatchObject({ starter: 'weekend', changed: false })
    f.ok(f.P, { type: 'saveRoutine', id: r.id, name: r.name, steps: r.steps.slice(0, 1) })
    expect(routine('Fim de semana')).toMatchObject({ starter: 'weekend', changed: true })
    f.ok(f.P, { type: 'archiveRoutine', id: r.id })
    expect(s().unused.routines).toMatchObject([{ id: r.id, starter: 'weekend', changed: true }])
    // Used again as it was left, by either id.
    f.ok(f.P, { type: 'useRoutine', starter: 'weekend' })
    expect(routine('Fim de semana')!.steps).toHaveLength(1)
    f.ok(f.P, { type: 'resetRoutine', id: r.id })
    expect(routine('Fim de semana')).toMatchObject({ changed: false, steps: r.steps.map(({ name, durationMs, value }) => ({ name, durationMs, value })) })
    expect(f.err(f.P, { type: 'deleteRoutine', id: r.id })).toBe('forbidden')
  })
  it('the family’s own routine can be set aside, used again and deleted for good', () => {
    const { f, s, childId } = setup()
    const id = String(f.ok(f.P, { type: 'saveRoutine', name: 'morning', steps: [teeth] }).routineId)
    expect(s().routines.find((r) => r.id === id)).toMatchObject({ starter: null, changed: false })
    f.ok(f.P, { type: 'archiveRoutine', id })
    expect(f.err(f.P, { type: 'startRoutine', childId, routineId: id })).toBe('notFound')
    f.ok(f.P, { type: 'useRoutine', id })
    f.ok(f.P, { type: 'startRoutine', childId, routineId: id })
    f.ok(f.P, { type: 'archiveRoutine', id })
    f.ok(f.P, { type: 'deleteRoutine', id })
    expect(f.active(childId).run!.name).toBe('Manhã') // under way, it goes on
    expect(s().unused.routines).toEqual([])
    expect(f.err(f.P, { type: 'useRoutine', id })).toBe('notFound')
    expect(f.err(f.P, { type: 'resetRoutine', id })).toBe('notFound')
    expect(f.err(f.P, { type: 'useRoutine', starter: 'routine1' })).toBe('notFound')
  })
  it('refuses a child, names off the list and more than the limit', () => {
    const { f, C, task } = setup()
    for (const cmd of [{ type: 'useTemplate', name: 'bed' }, { type: 'useRoutine', starter: 'pets' }, { type: 'resetRoutine', id: 'x' }, { type: 'deleteRoutine', id: 'x' }] as const) expect(f.err(C, cmd)).toBe('forbidden')
    expect(f.err(f.P, { type: 'useTemplate', name: 'Coisa' })).toBe('nameInvalid')
    f.ok(f.P, { type: 'archiveTemplate', id: task('Lavar os dentes')!.id })
    for (let i = 5; i < LIMITS.templates; i++) f.ok(f.P, { type: 'saveTemplate', name: 'bed', durationMs: MIN, value: 1 })
    expect(f.err(f.P, { type: 'useTemplate', name: 'teeth' })).toBe('tooMany')
    expect(f.err(f.P, { type: 'useTemplate', name: 'desk' })).toBe('tooMany')
  })
})

describe('Library · families from before', () => {
  /** As 0.9.0 left it: one app routine with other times, one of the family with an app name, one removed. */
  const old = () => {
    const x = setup()
    const { f, routine } = x
    const m = routine('Manhã')!
    f.ok(f.P, { type: 'saveRoutine', id: m.id, name: m.name, steps: m.steps.map((s) => ({ ...s, value: 7 })) })
    f.ok(f.P, { type: 'saveRoutine', name: 'afterschool', steps: [teeth] })
    f.ok(f.P, { type: 'archiveRoutine', id: routine('Hora de dormir')!.id })
    f.db.run('ALTER TABLE routines DROP COLUMN starter')
    f.db.run("UPDATE meta SET v = '4' WHERE k = 'schema'")
    return x
  }
  const seen = (s: ParentState) => [s.routines, s.unused.routines].map((all) => all.map((r) => [r.name, r.starter, r.changed, r.steps.length]).sort())
  const want = [
    [['Depois da escola', null, false, 1], ['Depois da escola', 'afterschool', false, 3], ['Manhã', 'morning', true, 4]].sort(),
    [['Hora de dormir', 'bedtime', false, 4]],
  ]
  const restored = (f: ReturnType<typeof family>, copy: any) => {
    const e = new Engine(nodeDb(), { now: () => f.now })
    e.init()
    e.importData(JSON.parse(JSON.stringify(copy)))
    return e.state({ deviceId: e.parentSignIn('sub', 'iPhone', 'pt-PT').deviceId, role: 'parent', childId: null }) as ParentState
  }

  it('the app’s routines are recognised, in an upgrade and in a restored copy', () => {
    const { f, s } = old()
    const copy = f.e.exportData()
    f.e.init()
    expect(seen(s())).toEqual(want)
    expect(seen(restored(f, { ...copy, schema: 4 }))).toEqual(want)
  })
  it('a new copy keeps whose each routine is, and one edited by hand cannot invent any', () => {
    const { f, s, routine } = setup()
    const m = routine('Manhã')!
    f.ok(f.P, { type: 'archiveRoutine', id: m.id })
    const own = String(f.ok(f.P, { type: 'saveRoutine', name: 'morning', steps: m.steps }).routineId)
    const copy = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(seen(restored(f, copy))).toEqual(seen(s()))
    const rows = copy.tables.routines as { id: string; starter: string | null }[]
    rows.find((r) => r.id === own)!.starter = 'constructor'
    rows.find((r) => r.id === m.id)!.starter = 'bedtime' // already taken by another one
    const e = restored(f, copy)
    expect([...e.routines, ...e.unused.routines].filter((r) => r.starter === null)).toHaveLength(2)
  })
})
