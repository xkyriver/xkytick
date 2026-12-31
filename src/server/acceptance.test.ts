// Acceptance matrix (ACCEPTANCE_CRITERIA.md) against the family engine with a
// controlled clock, fictional profiles and a simulated push provider. One
// describe per scenario id; C01–C11 parts that need a phone are in the
// physical matrix (docs/VERIFICATION.md).

import { describe, expect, it } from 'vitest'
import { localDate } from '../domain/calendar'
import { activeMs, proposal } from '../domain/scoring'
import type { TaskView } from '../lib/protocol'
import { Engine, type Actor } from './engine'
import { nodeDb } from './sqlite-node'
import { breakfast, dress, family, MIN, START, teeth } from './testkit'

const T = (t: TaskView, now: number) => (t.state === 'awaiting' ? t.frozenMs! : activeMs(t.segments, now))
const prop = (t: TaskView, now: number) => proposal(T(t, now), t.durationMs, t.value)
let declN = 0
const tap = (f: ReturnType<typeof family>, C: Actor, t: TaskView, o: { tapAt?: number; delayMs?: number | null; attempt?: number; id?: string } = {}) =>
  f.run(C, {
    type: 'declare',
    taskId: t.id,
    attempt: o.attempt ?? t.attempt,
    declarationId: o.id ?? `decl-${++declN}`,
    tapAt: o.tapAt ?? f.now,
    delayMs: o.delayMs === undefined ? 0 : o.delayMs,
  })

describe('README example · breakfast of 10 minutes', () => {
  it('opens late, alerts at 08:10, taps at 08:12, parent reviews at 08:30: −2, balance 5 → 3', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(2 * MIN)
    const t0 = f.active(childId)
    expect(T(t0, f.now)).toBe(2 * MIN)
    f.e.ack(C, { taskId: t0.id, attempt: 1, kind: 'opened' })
    f.advance(8 * MIN)
    expect(f.sentKinds(C.deviceId)).toContain('timeUpChild')
    expect(f.sentKinds(f.P.deviceId)).toContain('checkTaskParent')
    f.advance(2 * MIN)
    tap(f, C, f.active(childId))
    f.advance(18 * MIN)
    const t = f.active(childId)
    expect(t.state).toBe('awaiting')
    expect(t.frozenMs).toBe(12 * MIN)
    expect(prop(t, f.now)).toBe(-2)
    expect(f.childOf(childId).balance).toBe(5)
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'reject' })
    expect(f.childOf(childId).balance).toBe(3)
  })
})

describe('A01 · template and edited copy', () => {
  it('copy shows ±3 with 8 min while the template keeps 10 min and ±2', () => {
    const f = family()
    const { childId } = f.addChild()
    const tplId = f.ok(f.P, { type: 'saveTemplate', ...breakfast }).templateId
    f.ok(f.P, { type: 'startTask', childId, task: { ...breakfast, durationMs: 8 * MIN, value: 3, templateId: tplId } })
    const t = f.active(childId)
    expect([t.durationMs, t.value]).toEqual([8 * MIN, 3])
    const tpl = f.parentState().templates.find((x) => x.id === tplId)!
    expect([tpl.durationMs, tpl.value]).toEqual([10 * MIN, 2])
    // One magnitude only: the task has no separate penalty field.
    expect(Object.keys(t).filter((k) => /value|penalt|reward/i.test(k))).toEqual(['value'])
  })
})

describe('A02 · exact deadline in milliseconds through the engine', () => {
  it.each([
    [599_999, 2],
    [600_000, 2],
    [600_001, -2],
  ])('tap at %i ms gives %i', (ms, expected) => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(ms)
    tap(f, C, f.active(childId))
    expect(prop(f.active(childId), f.now)).toBe(expected)
  })
})

describe('A03 · later limits through the engine', () => {
  it('−2, −2, −4 around 20 min and −4, −4, −6 around 30 min', () => {
    const f = family()
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const seq = [20 * MIN - 1, 20 * MIN, 20 * MIN + 1, 30 * MIN - 1, 30 * MIN, 30 * MIN + 1].map((ms) => {
      f.advanceTo(START + ms)
      return prop(f.active(childId), f.now)
    })
    expect(seq).toEqual([-2, -2, -4, -4, -4, -6])
  })
})

describe('A04 · no tap and no decision for 30 minutes', () => {
  it('both see the delay, −4 at 30 min and −6 after, balance untouched, no periodic postings', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const movements = () => f.e.ledger(f.P, childId, null).rows.length
    const before = movements()
    f.advanceTo(START + 30 * MIN)
    expect(prop(f.active(childId), f.now)).toBe(-4)
    expect(prop(f.childState(C).child!.active!, f.now)).toBe(-4)
    f.advanceTo(START + 30 * MIN + 1)
    expect(prop(f.active(childId), f.now)).toBe(-6)
    expect(f.childOf(childId).balance).toBe(5)
    expect(movements()).toBe(before)
    expect(f.active(childId).state).toBe('running')
  })
})

describe('A05 · tap at 12 min, decision 18 min later', () => {
  it('time stays at 12 min, −2, no alerts after the tap; one confirmation moves 5 to 3', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(12 * MIN)
    tap(f, C, f.active(childId))
    const sentAfterTap = f.sent.length
    f.advance(18 * MIN)
    const t = f.active(childId)
    expect(t.frozenMs).toBe(12 * MIN)
    expect(prop(t, f.now)).toBe(-2)
    expect(f.sent.length - sentAfterTap).toBe(1) // only the parent's "task to review"
    expect(f.sent.at(-1)!.payload.kind).toBe('declared')
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'reject' })
    expect(f.childOf(childId).balance).toBe(3)
  })
})

describe('A06 · early tap returned by the parent', () => {
  it('T = 7 min, 3 min left, a new tap is allowed and the parent is told again', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(4 * MIN)
    tap(f, C, f.active(childId))
    f.advance(5 * MIN)
    let t = f.active(childId)
    f.ok(f.P, { type: 'returnTask', taskId: t.id, version: t.version })
    f.advance(3 * MIN)
    t = f.active(childId)
    expect(T(t, f.now)).toBe(7 * MIN)
    expect(t.durationMs - T(t, f.now)).toBe(3 * MIN)
    expect('ok' in tap(f, C, t)).toBe(true)
    f.flush()
    expect(f.sentKinds(f.P.deviceId).filter((k) => k === 'declared')).toHaveLength(2)
  })
})

describe('A07 · pause, resume, add and remove time', () => {
  it('T stays 4 min, D ends at 11 min, 7 min left, nothing at the old deadline', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(4 * MIN)
    let t = f.active(childId)
    f.ok(f.P, { type: 'pause', taskId: t.id, version: t.version })
    const sentBefore = f.sentKinds(C.deviceId).length
    f.advance(10 * MIN)
    expect(f.sentKinds(C.deviceId).length).toBe(sentBefore)
    t = f.active(childId)
    f.ok(f.P, { type: 'resume', taskId: t.id, version: t.version })
    t = f.active(childId)
    expect(T(t, f.now)).toBe(4 * MIN)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 12 * MIN })
    t = f.active(childId)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 11 * MIN })
    t = f.active(childId)
    expect(t.durationMs).toBe(11 * MIN)
    expect(t.durationMs - T(t, f.now)).toBe(7 * MIN)
    // The only deadline is now 7 min ahead.
    f.advance(7 * MIN - 1)
    expect(f.sentKinds(C.deviceId)).not.toContain('timeUpChild')
    f.advance(1)
    expect(f.sentKinds(C.deviceId)).toContain('timeUpChild')
  })
})

describe('A08 · shorten below elapsed time, then extend', () => {
  it('−2 with D = 4 and T = 8, then +2 with D = 12; no movement', () => {
    const f = family()
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(8 * MIN)
    let t = f.active(childId)
    // The impact shown before confirming uses the same rule as the server.
    expect(proposal(T(t, f.now), 4 * MIN, t.value)).toBe(-2)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 4 * MIN })
    t = f.active(childId)
    expect(prop(t, f.now)).toBe(-2)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 12 * MIN })
    expect(prop(f.active(childId), f.now)).toBe(2)
    expect(f.e.ledger(f.P, childId, null).rows).toHaveLength(1)
    expect(f.err(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 0 })).toBe('durationInvalid')
  })
})

describe('A09 · restart and a late tap from the old attempt', () => {
  it('new attempt starts at zero; the old tap does not change it; cancel keeps the balance', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(6 * MIN)
    const old = f.active(childId)
    f.ok(f.P, { type: 'restart', taskId: old.id, version: old.version })
    f.advance(1 * MIN)
    const r = tap(f, C, old, { attempt: 1, tapAt: START + 5 * MIN, delayMs: null })
    expect('ok' in r && r.ok!.status).toBe('stale')
    const t = f.active(childId)
    expect(t.attempt).toBe(2)
    expect(t.state).toBe('running')
    expect(T(t, f.now)).toBe(1 * MIN)
    expect(f.parentState().notices.map((n) => n.kind)).toContain('staleDeclaration')
    f.ok(f.P, { type: 'cancel', taskId: t.id, version: t.version })
    expect(f.childOf(childId).balance).toBe(5)
    expect(f.childOf(childId).active).toBeNull()
    expect(f.childOf(childId).ready).toHaveLength(0)
  })
})

describe('A10 · four decisions in separate tasks', () => {
  it('+V, −V, 0, +V with notes visible to both', () => {
    const f = family()
    const { childId, C } = f.addChild()
    const decide = (decision: 'approve' | 'reject' | 'neutral', runMs: number, doTap: boolean, note: string) => {
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      f.advance(runMs)
      if (doTap) tap(f, C, f.active(childId))
      const t = f.active(childId)
      return f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision, note }).points
    }
    expect(decide('approve', 5 * MIN, false, 'Nice one!')).toBe(2)
    expect(decide('reject', 8 * MIN, true, 'One part is still missing.')).toBe(-2)
    expect(decide('neutral', 25 * MIN, true, 'The time was not right.')).toBe(0)
    expect(decide('approve', 15 * MIN, true, 'I saw your effort.')).toBe(2)
    const rows = f.e.ledger(C, childId, null).rows
    expect(rows.slice(0, 4).map((r) => [r.delta, r.note])).toEqual([
      [2, 'I saw your effort.'],
      [0, 'The time was not right.'],
      [-2, 'One part is still missing.'],
      [2, 'Nice one!'],
    ])
    expect(f.childState(C).child!.balance).toBe(7)
    expect(f.childState(C).child!.lastResult!.note).toBe('I saw your effort.')
  })
})

describe('A11 · two start orders and two children', () => {
  it('one open task per child; profiles do not see or affect each other', () => {
    const f = family()
    const a = f.addChild('zaruk')
    const b = f.addChild('mirelva')
    f.ok(f.P, { type: 'startTask', childId: a.childId, task: breakfast })
    expect(f.err(f.P, { type: 'startTask', childId: a.childId, task: teeth })).toBe('childBusy')
    f.ok(f.P, { type: 'startTask', childId: b.childId, task: teeth })
    expect(f.childState(a.C).child!.active!.name).toBe('Breakfast')
    expect(f.childState(b.C).child!.active!.name).toBe('Brush teeth')
    expect(() => f.e.ledger(a.C, b.childId, null)).toThrow('notFound')
    expect(() => f.e.taskDetail(a.C, f.active(b.childId).id)).toThrow('notFound')
    expect(tap(f, a.C, f.active(b.childId))).toMatchObject({ error: { code: 'notFound' } })
  })
})

describe('A12 · scheduled task meets a paused or pending one', () => {
  it.each(['paused', 'awaiting'] as const)('with the current task %s, the new one waits without running late', (state) => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: teeth, date: '2026-12-21', time: '08:05' })
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(2 * MIN)
    const t = f.active(childId)
    if (state === 'paused') f.ok(f.P, { type: 'pause', taskId: t.id, version: t.version })
    else tap(f, C, t)
    f.advanceTo(START + 6 * MIN)
    expect(f.active(childId).name).toBe('Pequeno-almoço')
    expect(f.active(childId).state).toBe(state)
    const s = f.parentState().schedules[0]
    expect(s.state).toBe('conflict')
    expect(f.parentState().notices.map((n) => n.kind)).toContain('scheduleConflict')
    expect(f.sentKinds(f.P.deviceId)).toContain('scheduleConflict')
    // Starting it later begins from zero.
    const cur = f.active(childId)
    f.ok(f.P, { type: 'cancel', taskId: cur.id, version: cur.version })
    f.ok(f.P, { type: 'startScheduleNow', scheduleId: s.id })
    expect(T(f.active(childId), f.now)).toBe(0)
  })
})

describe('A13 · scheduled routine with both apps closed', () => {
  it('first step starts on the server at the planned time; the next waits for a manual start', () => {
    const f = family()
    const { childId, C } = f.addChild()
    const routineId = f.ok(f.P, { type: 'saveRoutine', name: 'Morning', steps: [breakfast, teeth, dress] }).routineId
    f.ok(f.P, { type: 'schedule', childId, kind: 'routine', routineId, date: '2026-12-21', time: '08:30' })
    // The alarm wakes 20 s late: the step still starts at 08:30 exactly.
    f.jump(30 * MIN + 20_000)
    f.e.runDue()
    f.flush()
    const t = f.active(childId)
    expect(t.name).toBe('Pequeno-almoço')
    expect(t.startedAt).toBe(START + 30 * MIN)
    expect(T(t, f.now)).toBe(20_000)
    expect(f.sentKinds(C.deviceId)).toContain('start')
    f.advance(5 * MIN)
    tap(f, C, f.active(childId))
    const a = f.active(childId)
    f.ok(f.P, { type: 'evaluate', taskId: a.id, version: a.version, decision: 'approve' })
    expect(f.childOf(childId).active).toBeNull()
    const ready = f.childOf(childId).ready
    expect(ready.map((r) => r.name)).toEqual(['Lavar os dentes'])
    f.advance(10 * MIN)
    expect(f.childOf(childId).active).toBeNull()
    f.ok(f.P, { type: 'startReady', taskId: ready[0].id })
    expect(f.active(childId).name).toBe('Lavar os dentes')
  })
})

describe('A14 · «Avaliar e iniciar a próxima» repeated after a network failure', () => {
  it('one decision and one start; the last step closes the routine; a correction does not relaunch', () => {
    const f = family()
    const { childId } = f.addChild()
    const routineId = f.ok(f.P, { type: 'saveRoutine', name: 'Morning', steps: [breakfast, teeth, dress] }).routineId
    f.ok(f.P, { type: 'startRoutine', childId, routineId })
    f.advance(5 * MIN)
    const first = f.active(childId)
    const cmd = { type: 'evaluate' as const, taskId: first.id, version: first.version, decision: 'approve' as const, next: true }
    const r1 = f.ok(f.P, cmd, 'retry-key-0001')
    const r2 = f.ok(f.P, cmd, 'retry-key-0001')
    expect(r2).toEqual(r1)
    expect(f.err(f.P, cmd)).toBe('wrongState')
    expect(f.active(childId).name).toBe('Lavar os dentes')
    expect(f.e.ledger(f.P, childId, null).rows.filter((r) => r.kind === 'task')).toHaveLength(1)
    f.advance(MIN)
    let t = f.active(childId)
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve', next: true })
    f.advance(MIN)
    t = f.active(childId)
    expect(t.run).toMatchObject({ step: 3, steps: 3 })
    const last = f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve', next: true })
    expect(last.routineDone).toBe(true)
    expect(f.childOf(childId).active).toBeNull()
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: first.id, version: f.versionOf(first.id), decision: 'reject' })
    expect(f.childOf(childId).active).toBeNull()
    expect(f.childOf(childId).ready).toHaveLength(0)
  })
})

describe('A15 · scheduling across the Lisbon clock change', () => {
  it('a skipped time asks for another; an ambiguous one asks which; one occurrence starts once', () => {
    const f = family({ start: Date.UTC(2026, 2, 28, 12, 0) })
    const { childId } = f.addChild()
    expect(f.err(f.P, { type: 'schedule', childId, kind: 'task', task: teeth, date: '2026-03-29', time: '01:30' })).toBe('timeNonexistent')
    const f2 = family({ start: Date.UTC(2026, 9, 24, 12, 0) })
    const c2 = f2.addChild()
    const r = f2.run(f2.P, { type: 'schedule', childId: c2.childId, kind: 'task', task: teeth, date: '2026-10-25', time: '01:30' })
    expect('error' in r && r.error.code).toBe('timeAmbiguous')
    const options = ('error' in r && (r.error.params!.options as number[])) || []
    expect(options).toHaveLength(2)
    f2.ok(f2.P, { type: 'schedule', childId: c2.childId, kind: 'task', task: teeth, date: '2026-10-25', time: '01:30', choice: options[1] })
    f2.advanceTo(options[1] + 30_000)
    f2.e.runDue()
    f2.e.runDue()
    const t = f2.active(c2.childId)
    expect(t.startedAt).toBe(options[1])
    expect(f2.db.all("SELECT id FROM tasks WHERE schedule_id IS NOT NULL")).toHaveLength(1)
  })
})

describe('B01 · negative balance compensated by a credit', () => {
  it('−3 then +5 gives +2, with the balance after each line and no automatic consequence', () => {
    const f = family({ opening: 2 })
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'adjust', childId, delta: -5, note: 'settle' })
    expect(f.childOf(childId).balance).toBe(-3)
    f.ok(f.P, { type: 'adjust', childId, delta: 5, note: 'bonus' })
    const rows = f.e.ledger(C, childId, null).rows
    expect(rows.map((r) => r.balanceAfter)).toEqual([2, -3, 2])
    expect(f.childState(C).child!.balance).toBe(2)
    expect(f.parentState().notices).toHaveLength(0)
  })
})

describe('B02 · the DATABASE.md extract example', () => {
  it('balances 5, 7, 6, 2, 4; repeating the void or editing a note changes nothing', () => {
    const f = family({ opening: 5 })
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(5 * MIN)
    const t = f.active(childId)
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })
    const adj = f.ok(f.P, { type: 'adjust', childId, delta: -1, note: 'settle' }).adjustmentId
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject', reason: 'checked' })
    const voidCmd = { type: 'voidEvaluation', childId, taskId: t.id, version: f.versionOf(t.id) } as const
    f.ok(f.P, voidCmd, 'void-key-0001')
    const balances = () => f.e.ledger(C, childId, null).rows.map((r) => r.balanceAfter).reverse()
    expect(balances()).toEqual([5, 7, 6, 2, 4])
    expect(f.e.ledger(f.P, childId, null).rows.map((r) => r.delta).reverse()).toEqual([5, 2, -1, -4, 2])
    f.ok(f.P, voidCmd, 'void-key-0001')
    expect(f.err(f.P, { ...voidCmd, version: f.versionOf(t.id) })).toBe('alreadyVoided')
    f.ok(f.P, { type: 'editAdjustment', childId, adjustmentId: adj, revision: 1, delta: -1, note: 'mistake' })
    expect(balances()).toEqual([5, 7, 6, 2, 4])
    const stats = f.e.stats(f.P, childId, '2026-12-21', '2026-12-21').stats
    expect(stats.approval.den).toBe(0)
    const voided = f.e.ledger(C, childId, null).rows.filter((r) => r.voided).map((r) => r.kind)
    expect(voided.sort()).toEqual(['correction', 'task', 'void'])
  })
})

describe('B03 · simultaneous decisions from computer and phone', () => {
  it('only one decision is in force; a retry after a lost response returns the same result', () => {
    const f = family()
    const { childId } = f.addChild()
    const phone = f.e.parentSignIn('google-sub-parent', 'Phone', 'pt-PT')
    const P2: Actor = { deviceId: phone.deviceId, role: 'parent', childId: null }
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(5 * MIN)
    const t = f.active(childId)
    const a = f.run(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' }, 'laptop-key-01')
    const b = f.run(P2, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'reject' }, 'phone-key-001')
    expect('ok' in a).toBe(true)
    expect('error' in b && b.error.code).toBe('wrongState')
    // Response lost after the write: the laptop repeats the same request.
    const again = f.run(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' }, 'laptop-key-01')
    expect('ok' in again && again.ok).toEqual('ok' in a && a.ok)
    expect(f.e.ledger(f.P, childId, null).rows.filter((r) => r.kind === 'task')).toHaveLength(1)
    // A different intention needs the explicit correction.
    f.ok(P2, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' })
    expect(f.childOf(childId).balance).toBe(3)
    expect(f.run(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'reject' }, 'laptop-key-01')).toMatchObject({ error: { code: 'keyReused' } })
  })
})

describe('B04 · reset modes across boundaries with the apps closed', () => {
  it('daily: one reset per boundary, also across the March clock change; repeated alarms add nothing', () => {
    const f = family({ start: Date.UTC(2026, 2, 27, 20, 0), opening: 5 })
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 0 })
    f.ok(f.P, { type: 'adjust', childId, delta: 3, note: 'good' })
    f.advanceTo(Date.UTC(2026, 2, 30, 9, 0))
    f.e.runDue()
    f.e.runDue()
    const resets = f.e.ledger(f.P, childId, null).rows.filter((r) => r.kind === 'reset')
    expect(resets.map((r) => r.at).reverse()).toEqual([Date.UTC(2026, 2, 28, 0, 0), Date.UTC(2026, 2, 29, 0, 0), Date.UTC(2026, 2, 29, 23, 0)])
    expect(resets.map((r) => r.delta).reverse()).toEqual([-8, 0, 0])
    expect(f.childOf(childId).balance).toBe(0)
    expect(f.e.verifyLedger().every((v) => v.ok)).toBe(true)
  })
  it('weekly and monthly boundaries; permanent keeps the balance; manual resets on request', () => {
    const f = family({ opening: 4 })
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'setPolicy', mode: 'weekly', base: 1 })
    f.advanceTo(Date.UTC(2026, 11, 28, 0, 0) + 1)
    expect(f.childOf(childId).balance).toBe(1)
    f.ok(f.P, { type: 'setPolicy', mode: 'monthly', base: 0 })
    f.advanceTo(Date.UTC(2027, 0, 1, 0, 0) + 1)
    expect(f.childOf(childId).balance).toBe(0)
    f.ok(f.P, { type: 'setPolicy', mode: 'permanent', base: 0 })
    f.ok(f.P, { type: 'adjust', childId, delta: 6, note: '' })
    f.advanceTo(Date.UTC(2027, 3, 1))
    expect(f.childOf(childId).balance).toBe(6)
    expect(f.err(f.P, { type: 'resetNow', childId })).toBe('notManualMode')
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 2 })
    f.ok(f.P, { type: 'resetNow', childId })
    expect(f.childOf(childId).balance).toBe(2)
    expect(f.e.ledger(f.P, childId, null, 200).rows.length).toBeGreaterThan(4)
  })
})

describe('B05 · completion before midnight, decision after; correction of a closed period', () => {
  it('statistics count the completion day, points the decision day; old correction keeps today', () => {
    const f = family({ start: Date.UTC(2026, 11, 21, 23, 40), opening: 0 })
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 0 })
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(5 * MIN)
    const early = f.active(childId)
    f.ok(f.P, { type: 'evaluate', taskId: early.id, version: early.version, decision: 'approve' })
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(8 * MIN) // 23:53
    tap(f, C, f.active(childId))
    f.advanceTo(Date.UTC(2026, 11, 22, 0, 5))
    const t = f.active(childId)
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })
    const st = f.e.stats(f.P, childId, '2026-12-21', '2026-12-22').stats
    expect(st.days.map((d) => d.onTime.num)).toEqual([2, 0])
    const taskRow = f.e.ledger(f.P, childId, null).rows.find((r) => r.origin === `task:${t.id}`)!
    expect(localDate(taskRow.at, 'Europe/Lisbon')).toBe('2026-12-22')
    expect(f.childOf(childId).balance).toBe(2)
    // Correcting the first task (a closed period) shows the change there, net zero today.
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: early.id, version: f.versionOf(early.id), decision: 'reject' })
    expect(f.childOf(childId).balance).toBe(2)
    const rows = f.e.ledger(f.P, childId, null).rows
    expect(rows[0].kind).toBe('compensation')
    expect(rows[1].kind).toBe('correction')
    expect(rows[0].periodId).toBe(rows[1].periodId)
    expect(f.e.verifyLedger().every((v) => v.ok)).toBe(true)
  })
})

describe('B06 · statistics of a small week', () => {
  it('approval 2/3, punctuality 2/3 with different members, mean 9 min, no data on an empty day', () => {
    const f = family()
    const { childId, C } = f.addChild()
    const tplId = f.ok(f.P, { type: 'saveTemplate', ...breakfast }).templateId
    const one = (mins: number, decision: 'approve' | 'reject' | 'neutral') => {
      f.ok(f.P, { type: 'startTask', childId, task: { ...breakfast, templateId: tplId } })
      f.advance(mins * MIN)
      tap(f, C, f.active(childId))
      const t = f.active(childId)
      f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision })
      return t.id
    }
    one(6, 'approve')
    one(9, 'reject')
    one(12, 'approve')
    one(4, 'neutral')
    const gone = one(5, 'approve')
    f.ok(f.P, { type: 'voidEvaluation', childId, taskId: gone, version: f.versionOf(gone) })
    f.ok(f.P, { type: 'adjust', childId, delta: 3, note: '' })
    const st = f.e.stats(C, childId, '2026-12-20', '2026-12-21').stats
    expect(st.approval).toEqual({ num: 2, den: 3 })
    expect(st.punctuality).toEqual({ num: 2, den: 3 })
    expect(st.perTemplate[0]).toMatchObject({ n: 3, avgMs: 9 * MIN, lateCount: 1, avgLateMs: 2 * MIN })
    expect(st.neutral).toBe(1)
    expect(st.days[0].onTime.den).toBe(0)
    expect(st.days[0].balance).toBeNull()
  })
})

describe('B07 · restore a fictional copy into an isolated installation', () => {
  it('balances and states match, the next event is recovered, no device or session comes back', () => {
    const f = family()
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(3 * MIN)
    f.ok(f.P, { type: 'adjust', childId, delta: 4, note: 'bonus' })
    f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: teeth, date: '2026-12-21', time: '09:00' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(JSON.stringify(dump)).not.toContain('web.push.apple.com')
    const db2 = nodeDb()
    const e2 = new Engine(db2, { now: () => f.now })
    e2.init()
    e2.importData(dump)
    expect(e2.verifyLedger()).toEqual([{ childId, ok: true, firstBad: null }])
    expect(e2.balance(childId)).toBe(f.e.balance(childId))
    expect(e2.nextWake()).toBe(f.e.nextWake())
    expect(db2.all('SELECT * FROM devices')).toHaveLength(0)
    expect(e2.takeDeliveries()).toHaveLength(0)
    expect(() => e2.parentSignIn('someone-else', 'x', 'en-US')).not.toThrow() // a fresh restore binds on next sign-in
  })
})

describe('C01 · alert matrix, thresholds and languages', () => {
  it('a 10 min task gets start, 2 min, 30 s and time up in the child language; parent in theirs', () => {
    const f = family({ childLang: 'en-US', parentLang: 'pt-PT' })
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(5 * MIN)
    expect(f.sentKinds(C.deviceId)).toEqual(['start']) // nothing at half time
    f.advance(6 * MIN)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'warn120', 'warn30', 'timeUpChild'])
    expect(f.sent.find((p) => p.deviceId === C.deviceId && p.payload.kind === 'warn120')!.payload.body).toBe('2 minutes left')
    expect(f.sent.find((p) => p.deviceId === f.P.deviceId && p.payload.kind === 'checkTaskParent')!.payload.body).toBe('O tempo de uma tarefa acabou. Verifica a tarefa')
  })
  it('a 2 min task gets only the 30 s reminder; a 30 s task only start and end; a disabled one is skipped', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: { ...teeth, durationMs: 2 * MIN } })
    f.advance(3 * MIN)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'warn30', 'timeUpChild'])
    let t = f.active(childId)
    f.ok(f.P, { type: 'cancel', taskId: t.id, version: t.version })
    f.ok(f.P, { type: 'startTask', childId, task: { ...teeth, durationMs: 30_000 } })
    f.advance(MIN)
    expect(f.sentKinds(C.deviceId).slice(3)).toEqual(['cancelled', 'start', 'timeUpChild'])
    t = f.active(childId)
    f.ok(f.P, { type: 'cancel', taskId: t.id, version: t.version })
    f.ok(f.P, { type: 'setSettings', warn120: false })
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(11 * MIN)
    expect(f.sentKinds(C.deviceId).slice(6)).toEqual(['cancelled', 'start', 'warn30', 'timeUpChild'])
  })
  it('editing does not replay given reminders nor fire a burst of passed ones', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(8.5 * MIN) // 2 min reminder given
    let t = f.active(childId)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 15 * MIN })
    f.advance(6 * MIN)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'warn120')).toHaveLength(1)
    t = f.active(childId)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 15 * MIN - 50_000 })
    f.advance(MIN)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'warn30')).toHaveLength(1)
  })
})

describe('C02 · provider accepts, phone does not confirm, then receives, then opens', () => {
  it('parent warned once; sent, received and opened are distinct; start time unchanged', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.flush()
    let t = f.active(childId)
    expect(t.pushSentAt).toBe(START)
    expect(t.receivedAt).toBeNull()
    f.advance(29_999)
    expect(f.sentKinds(f.P.deviceId)).not.toContain('noConfirm')
    f.advance(1)
    f.advance(5 * MIN)
    expect(f.sentKinds(f.P.deviceId).filter((k) => k === 'noConfirm')).toHaveLength(1)
    const startPush = f.sent.find((p) => p.deviceId === C.deviceId && p.payload.kind === 'start')!
    f.e.ack(C, { deliveryId: startPush.id })
    t = f.active(childId)
    expect(t.receivedAt).toBe(f.now)
    expect(t.openedAt).toBeNull()
    f.advance(MIN)
    f.e.ack(C, { taskId: t.id, attempt: 1, kind: 'opened' })
    f.e.ack(C, { taskId: t.id, attempt: 1, kind: 'received' })
    t = f.active(childId)
    expect(t.openedAt).toBe(f.now)
    expect(t.receivedAt).toBe(f.now - MIN)
    expect(t.startedAt).toBe(START)
  })
  it('without any reachable child device the parent is told at once', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.e.setSubscription(C, null)
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    expect(f.parentState().notices.map((n) => n.kind)).toContain('deliveryImpossible')
    expect(f.active(childId).deliveryPossible).toBe(false)
    f.flush()
    expect(f.sentKinds(f.P.deviceId)).toContain('deliveryImpossible')
  })
})

describe('C03 · tap without network, reopen, reconnect', () => {
  it('local time is kept as an estimate; the decision needs the parent to pick the time; no automatic debit', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(9 * MIN)
    const t0 = f.active(childId)
    const tapAt = f.now
    f.advance(4 * MIN) // offline; the server deadline passes
    const r = tap(f, C, t0, { tapAt, delayMs: null })
    expect('ok' in r && r.ok!.confidence).toBe('uncertain')
    const t = f.active(childId)
    expect(t.declaration).toMatchObject({ confidence: 'uncertain', estimateMs: 9 * MIN, receiptMs: 13 * MIN })
    expect(prop(t, f.now)).toBe(2)
    expect(f.childOf(childId).balance).toBe(5)
    expect(f.err(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })).toBe('timeBasisRequired')
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve', timeBasis: 'estimate' })
    expect(f.childOf(childId).balance).toBe(7)
  })
  it('after a cancel or restart by the parent, the delayed tap changes nothing', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(4 * MIN)
    const t = f.active(childId)
    f.ok(f.P, { type: 'cancel', taskId: t.id, version: t.version })
    const r = tap(f, C, t, { tapAt: f.now - MIN, delayMs: null })
    expect('ok' in r && r.ok!.status).toBe('stale')
    expect(f.childOf(childId).balance).toBe(5)
  })
  it('a repeated send of the same tap is applied once', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(4 * MIN)
    const t = f.active(childId)
    tap(f, C, t, { id: 'same-tap-0001' })
    f.advance(MIN)
    const again = tap(f, C, t, { id: 'same-tap-0001' })
    expect('ok' in again && again.ok!.status).toBe('applied')
    expect(f.active(childId).frozenMs).toBe(4 * MIN)
  })
})

describe('C04 · local clock changes never move deadlines or points', () => {
  it('a tap claiming a time far in the past or future is bounded by the server', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(15 * MIN)
    tap(f, C, f.active(childId), { tapAt: f.now - 60 * MIN, delayMs: 0 })
    // A claim far from the server's clock is never confirmed: the parent sees
    // both times (bounded by the attempt start) and picks one.
    const t = f.active(childId)
    expect(t.declaration).toMatchObject({ confidence: 'uncertain', estimateMs: 0, receiptMs: 15 * MIN })
    expect(f.err(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })).toBe('timeBasisRequired')
    // A confirmed tap with a small skew moves back at most the confirmation window.
    const h = family()
    const hc = h.addChild()
    h.ok(h.P, { type: 'startTask', childId: hc.childId, task: breakfast })
    h.advance(15 * MIN)
    tap(h, hc.C, h.active(hc.childId), { tapAt: h.now - 4_000, delayMs: 3_000 })
    expect(h.active(hc.childId).frozenMs).toBe(15 * MIN - 4_000)
    const g = family()
    const c = g.addChild()
    g.ok(g.P, { type: 'startTask', childId: c.childId, task: breakfast })
    g.advance(5 * MIN)
    tap(g, c.C, g.active(c.childId), { tapAt: g.now + 60 * MIN, delayMs: null })
    expect(g.active(c.childId).frozenMs).toBe(5 * MIN)
  })
})

describe('C05 · repeated alarm, transient failure, expired subscription, obsolete reminder', () => {
  it('no second transition; limited retries; the gone subscription is removed; obsolete pushes are not sent', () => {
    const f = family()
    const { childId, C } = f.addChild()
    let failures = 2
    f.setAnswer((p) => (p.payload.kind === 'start' && failures-- > 0 ? 503 : 201))
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.flush()
    expect(f.sentKinds(C.deviceId)).toEqual([])
    f.advance(40_000)
    expect(f.sentKinds(C.deviceId)).toEqual(['start'])
    f.advanceTo(START + 10 * MIN)
    f.e.runDue()
    f.e.runDue()
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'timeUpChild')).toHaveLength(1)
    // A reminder queued just before a pause is not sent afterwards.
    let t = f.active(childId)
    f.ok(f.P, { type: 'cancel', taskId: t.id, version: t.version })
    f.setAnswer(() => 201)
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.jump(8 * MIN)
    f.e.runDue() // queues the 2 min reminder
    t = f.active(childId)
    f.ok(f.P, { type: 'pause', taskId: t.id, version: t.version })
    const n = f.sent.length
    f.flush()
    expect(f.sent.slice(n).map((p) => p.payload.kind)).not.toContain('warn120')
    // Expired subscription: 410 removes it.
    f.setAnswer((p) => (p.deviceId === C.deviceId ? 410 : 201))
    t = f.active(childId)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 20 * MIN })
    f.flush()
    expect(f.parentState().devices.find((d) => d.id === C.deviceId)!.push).toBe('gone')
  })
})

describe('C06 · a reminder and a balance reset at the same instant', () => {
  it('both are processed once and the next event stays scheduled', () => {
    const f = family({ start: Date.UTC(2026, 11, 21, 23, 50) })
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 0 })
    f.ok(f.P, { type: 'startTask', childId, task: { ...breakfast, durationMs: 12 * MIN } }) // 2 min reminder at 00:00
    f.jump(10 * MIN)
    f.e.runDue()
    f.e.runDue()
    f.flush()
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'warn120')).toHaveLength(1)
    expect(f.e.ledger(f.P, childId, null).rows.filter((r) => r.kind === 'reset')).toHaveLength(1)
    expect(f.e.nextWake()).toBe(Date.UTC(2026, 11, 21, 23, 50) + 12 * MIN - 30_000)
  })
})

describe('C07 · refused access', () => {
  it('expired, consumed and wrong codes; revoked device; another Google account', () => {
    const f = family()
    const childId = f.ok(f.P, { type: 'createChild', guardian: 'zaruk', opening: 0 }).childId
    const code = f.ok(f.P, { type: 'createInvite', childId }).code
    expect(() => f.e.pair('WRONGCODE', 'x', 'en-US')).toThrow('codeInvalid')
    f.jump(5 * 60_000 + 1)
    expect(() => f.e.pair(code, 'x', 'en-US')).toThrow('codeInvalid')
    const code2 = f.ok(f.P, { type: 'createInvite', childId }).code
    const dev = f.e.pair(code2.toLowerCase().replace(/(....)/, '$1-'), 'Phone', 'en-US')
    expect(() => f.e.pair(code2, 'Other', 'en-US')).toThrow('codeInvalid')
    // Until the parent confirms, the device only sees that it is pending.
    expect(f.e.actorFor(dev.deviceId)!.pending).toBe(true)
    f.ok(f.P, { type: 'confirmDevice', deviceId: dev.deviceId })
    f.ok(f.P, { type: 'revokeDevice', deviceId: dev.deviceId })
    expect(f.e.actorFor(dev.deviceId)).toBeNull()
    expect(() => f.e.parentSignIn('google-sub-intruder', 'x', 'en-US')).toThrow('notAuthorized')
  })
  it('owner recovery: a server-side rebind moves the parent role and ends the old sessions', () => {
    const f = family()
    const old = f.P.deviceId
    expect(() => f.e.parentSignIn('google-sub-new', 'New phone', 'pt-PT')).toThrow('notAuthorized')
    const { deviceId } = f.e.parentSignIn('google-sub-new', 'New phone', 'pt-PT', true)
    expect(f.e.device(old)?.revoked_at).not.toBeNull()
    expect(f.e.actorFor(deviceId)?.actor.role).toBe('parent')
    expect(() => f.e.parentSignIn('google-sub-parent', 'Laptop', 'pt-PT')).toThrow('notAuthorized')
  })

  it('too many wrong codes stop every open invitation', () => {
    const f = family()
    const childId = f.ok(f.P, { type: 'createChild', guardian: 'zaruk', opening: 0 }).childId
    const code = f.ok(f.P, { type: 'createInvite', childId }).code
    for (let i = 0; i < 10; i++) expect(() => f.e.pair(`BAD${i}XXXXX`, 'x', 'en-US')).toThrow()
    expect(() => f.e.pair(code, 'x', 'en-US')).toThrow('tooManyAttempts')
  })
  it('the invitation code is stored only as a hash and not kept in the command log', () => {
    const f = family()
    const childId = f.ok(f.P, { type: 'createChild', guardian: 'zaruk', opening: 0 }).childId
    const code = f.ok(f.P, { type: 'createInvite', childId }).code as string
    const dump = JSON.stringify([f.db.all('SELECT * FROM invites'), f.db.all('SELECT * FROM commands')])
    expect(dump).not.toContain(code)
  })
})

describe('C08 · the child profile cannot act as the parent', () => {
  it('every parent command is refused; another profile is invisible', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const t = f.active(childId)
    for (const cmd of [
      { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' },
      { type: 'pause', taskId: t.id, version: t.version },
      { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 60 * MIN },
      { type: 'adjust', childId, delta: 100, note: '' },
      { type: 'startTask', childId, task: teeth },
      { type: 'createInvite', childId },
      { type: 'setPolicy', mode: 'daily', base: 0 },
    ] as const)
      expect(f.err(C, cmd as never)).toBe('forbidden')
    const s = f.childState(C)
    expect(Object.keys(s)).not.toContain('devices')
    expect(Object.keys(s)).not.toContain('children')
  })
})

describe('C11 · no per-second work', () => {
  it('a 10 minute task creates a handful of jobs and pushes, not one per second', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.advance(35 * MIN)
    tap(f, C, f.active(childId))
    expect(f.db.all('SELECT key FROM jobs').length).toBeLessThanOrEqual(5)
    expect(f.sent.length).toBeLessThanOrEqual(7)
  })
})
