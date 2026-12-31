// Erasing one child for good, and telling parents about a change to the terms.

import { describe, expect, it } from 'vitest'
import { TERMS_CHANGE, TERMS_VERSION } from '../lib/terms'
import { breakfast, dress, family, MIN, teeth } from './testkit'

/** Two children, each with something in every table and a task still running. */
function busyFamily() {
  const f = family()
  const kids = [f.addChild(), f.addChild()]
  f.ok(f.P, { type: 'setExchange', enabled: true, minutesPerPoint: 5, days: [1, 2, 3, 4, 5, 6, 7] } as never)
  f.ok(f.P, { type: 'saveRoutine', name: 'morning', steps: [breakfast, teeth] })
  const routineId = f.parentState().routines[0].id
  for (const { childId, C } of kids) {
    const { taskId } = f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(2 * MIN)
    f.ok(C, { type: 'declare', taskId, attempt: f.active(childId).attempt, declarationId: `tap-${childId}-1`, tapAt: f.now, delayMs: 0 })
    f.ok(f.P, { type: 'evaluate', taskId, version: f.active(childId).version, decision: 'approve' })
    f.ok(f.P, { type: 'adjust', childId, delta: 3, note: '' })
    f.ok(C, { type: 'exchange', points: 1, minutesPerPoint: 5 })
    f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: dress, date: '2026-12-22', time: '09:00' })
    f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: dress, date: '2026-12-21', time: '08:30' })
    f.ok(f.P, { type: 'startRoutine', childId, routineId })
    f.ok(f.P, { type: 'createInvite', childId })
  }
  f.advanceTo(Date.UTC(2026, 11, 21, 8, 31)) // the start at 08:30 meets a task still open
  return { f, erased: kids[0], stays: kids[1] }
}

const TABLES = ['children', 'devices', 'invites', 'runs', 'schedules', 'tasks', 'segments', 'declarations', 'evaluations', 'adjustments', 'periods', 'movements', 'exchanges', 'commands', 'jobs', 'deliveries', 'notices']
const OWNED = ['devices', 'invites', 'runs', 'schedules', 'tasks', 'adjustments', 'periods', 'exchanges']

describe('erasing one child', () => {
  const ids = (f: ReturnType<typeof family>, childId: string) => [childId, ...OWNED.flatMap((t) => f.db.all<{ id: string }>(`SELECT id FROM ${t} WHERE child_id = ?`, childId).map((r) => r.id))]
  /** Every row that carries one of these ids. */
  const rowsWith = (f: ReturnType<typeof family>, some: string[]) =>
    Object.fromEntries(TABLES.map((t) => [t, f.db.all(`SELECT * FROM ${t}`).filter((r) => some.some((id) => JSON.stringify(r).includes(id)))]))

  it('leaves nothing that leads to the child, and nothing of the other one changes', () => {
    const { f, erased, stays } = busyFamily()
    const [hers, theirs] = [ids(f, erased.childId), ids(f, stays.childId)]
    const before = rowsWith(f, hers)
    for (const t of TABLES) expect(before[t].length, `the test has nothing in ${t}`).toBeGreaterThan(0)
    const other = rowsWith(f, theirs)
    const library = [f.parentState().templates, f.parentState().routines]

    f.ok(f.P, { type: 'eraseChild', childId: erased.childId }, 'erase-once')

    const after = rowsWith(f, hers)
    for (const t of TABLES) expect(after[t], t).toEqual([])
    expect(rowsWith(f, theirs)).toEqual(other)
    expect([f.parentState().templates, f.parentState().routines]).toEqual(library)
    expect(f.parentState().children.map((c) => c.id)).toEqual([stays.childId])
    expect(f.e.verifyLedger()).toEqual([{ childId: stays.childId, ok: true, firstBad: null }])
    // Repeated, it is the same answer; asked anew, there is no such child.
    f.ok(f.P, { type: 'eraseChild', childId: erased.childId }, 'erase-once')
    expect(f.err(f.P, { type: 'eraseChild', childId: erased.childId })).toBe('notFound')
  })

  it('ends the access of the devices, sends them nothing more and frees the guardian', () => {
    const { f, erased } = busyFamily()
    const { guardian } = f.childOf(erased.childId)
    expect(f.e.childDeviceIds(erased.childId)).toEqual([erased.C.deviceId])
    f.ok(f.P, { type: 'eraseChild', childId: erased.childId })
    expect(f.e.actorFor(erased.C.deviceId)).toBeNull()
    const sent = f.sent.length
    f.advance(3 * 24 * 60 * MIN)
    expect(f.sent.slice(sent).filter((p) => p.deviceId === erased.C.deviceId)).toEqual([])
    f.addChild(guardian)
    expect(f.e.verifyLedger().every((r) => r.ok)).toBe(true)
  })

  it('is only for the parent, and the copy made afterwards can be restored', () => {
    const { f, erased, stays } = busyFamily()
    for (const { C } of [erased, stays]) expect(f.err(C, { type: 'eraseChild', childId: erased.childId })).toBe('forbidden')
    f.ok(f.P, { type: 'eraseChild', childId: erased.childId })
    const g = family()
    g.e.importData(JSON.parse(JSON.stringify(f.e.exportData())))
    expect(g.parentState().children.map((c) => [c.id, c.balance])).toEqual(f.parentState().children.map((c) => [c.id, c.balance]))
  })
})

describe('a change to the terms or the privacy policy', () => {
  const termsChange = { version: '2027-02-01', text: { 'pt-PT': 'Exemplo.', 'en-US': 'Example.' } }

  it('is told to the parent in their language until it is read, never to a child', () => {
    const f = family({ termsChange })
    const { C } = f.addChild()
    expect(f.parentState().terms).toEqual({ version: '2027-02-01', text: 'Exemplo.' })
    f.ok(f.P, { type: 'setLang', lang: 'en-US' })
    expect(f.parentState().terms?.text).toBe('Example.')
    expect(JSON.stringify(f.childState(C))).not.toContain('Example.')
    expect(f.err(C, { type: 'seenTerms', version: '2027-02-01' })).toBe('forbidden')
    expect(f.err(f.P, { type: 'seenTerms', version: '2027-03-01' })).toBe('notFound')
    f.ok(f.P, { type: 'seenTerms', version: '2027-02-01' })
    expect(f.parentState().terms).toBeNull()
  })

  it('is not told to whoever registered with it already, but is to whoever accepted the earlier terms', () => {
    const f = family({ termsChange })
    f.e.acceptTerms('2027-02-01')
    expect(f.parentState().terms).toBeNull()
    f.e.acceptTerms('2026-12-31')
    expect(f.parentState().terms).not.toBeNull()
  })

  it('is published in both languages, and never dated before the terms in force', () => {
    if (!TERMS_CHANGE) return
    const { version, text } = TERMS_CHANGE as typeof termsChange
    expect(version >= TERMS_VERSION && text['pt-PT'].length > 0 && text['en-US'].length > 0).toBe(true)
  })
})
