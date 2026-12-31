// Regression tests for the independent review of 19 December 2026
// (problems 2, 3, 5–10). Each case reproduces a divergence the reviewer
// observed in version 0.1.0 and states the expected behaviour.

import { describe, expect, it } from 'vitest'
import { Engine, type Actor } from './engine'
import { activeMs } from '../domain/scoring'
import { nodeDb } from './sqlite-node'
import { breakfast, family, fakeSub, MIN, teeth } from './testkit'

function running() {
  const f = family()
  const { childId, C } = f.addChild()
  f.ok(f.P, { type: 'startTask', childId, task: breakfast })
  const t = f.active(childId)
  f.e.ack(C, { taskId: t.id, attempt: 1, kind: 'opened' })
  f.flush()
  return { f, C, childId, t }
}

describe('Review 2 · changing a reminder during a task keeps the other alerts (C01, C06)', () => {
  it('disabling the 2-minute reminder at minute 1 keeps the 30 s reminder and both time-up alerts', () => {
    const { f, C } = running()
    f.advance(MIN)
    f.ok(f.P, { type: 'setSettings', warn120: false })
    f.advance(9 * MIN + 1000)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'warn30', 'timeUpChild'])
    expect(f.sentKinds(f.P.deviceId)).toContain('checkTaskParent')
  })

  it('turning the reminder off and on again during the task gives it once', () => {
    const { f, C } = running()
    f.advance(MIN)
    f.ok(f.P, { type: 'setSettings', warn120: false })
    f.ok(f.P, { type: 'setSettings', warn120: true })
    f.advance(9 * MIN + 1000)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'warn120', 'warn30', 'timeUpChild'])
  })
})

describe('Review 3 · an old deadline is not sent after extending the task (C05)', () => {
  it('a time-up push that failed and is retried after an extension is dropped; the new deadline alerts once', () => {
    const { f, t, childId, C } = running()
    f.advance(9 * MIN + 59_000)
    f.setAnswer(() => 503)
    f.advance(1000) // deadline fires, the provider refuses
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 20 * MIN })
    f.setAnswer(() => 201)
    const before = f.sent.length
    f.advance(5000)
    const after = f.sent.slice(before).map((p) => p.payload.kind)
    expect(after).not.toContain('timeUpChild')
    expect(after).not.toContain('checkTaskParent')
    f.advance(10 * MIN)
    const child = f.sent.slice(before).filter((p) => p.deviceId === C.deviceId && p.payload.kind === 'timeUpChild')
    expect(child).toHaveLength(1)
  })

  it('a 2-minute reminder queued before an extension is no longer sent', () => {
    const { f, t, childId, C } = running()
    f.advance(8 * MIN - 1000)
    f.setAnswer(() => 503)
    f.advance(1000) // warn120 fires and fails
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 20 * MIN })
    f.setAnswer(() => 201)
    const before = f.sent.length
    f.advance(30_000)
    expect(f.sent.slice(before).filter((p) => p.deviceId === C.deviceId).map((p) => p.payload.kind)).not.toContain('warn120')
  })
})

describe('Review 7 · changing the base of a daily reset keeps the midnight alarm (B04)', () => {
  it('next wake-up stays at the next local midnight', () => {
    const f = family()
    f.addChild()
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 0 })
    const boundary = f.e.nextWake()
    expect(boundary).not.toBeNull()
    f.ok(f.P, { type: 'setPolicy', mode: 'daily', base: 3 })
    expect(f.e.nextWake()).toBe(boundary)
  })
})

describe('Review 8 · indicators cover only the requested days (R08)', () => {
  it('an approval outside the range is not counted', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    const stats = f.e.stats(f.P, childId, '2026-12-22', '2027-01-04').stats
    expect(stats.approval).toEqual({ num: 0, den: 0 })
    expect(stats.punctuality).toEqual({ num: 0, den: 0 })
    expect(stats.perTemplate).toEqual([])
    const today = f.e.stats(f.P, childId, '2026-12-21', '2026-12-21').stats
    expect(today.approval).toEqual({ num: 1, den: 1 })
  })
})

describe('Review 9 · an edited note shows in both profiles (B02)', () => {
  it('the child history shows the current note; points unchanged', () => {
    const { f, t, childId, C } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve', note: 'Boa!' })
    const balance = f.e.balance(childId)
    f.ok(f.P, { type: 'editNote', childId, taskId: t.id, version: f.versionOf(t.id), note: 'Excelente trabalho!' })
    const row = f.e.ledger(C, childId, null).rows.find((r) => r.origin === `task:${t.id}`)!
    expect(row.note).toBe('Excellent work!')
    expect(f.childOf(childId).lastResult?.note).toBe('Excelente trabalho!')
    expect(f.e.balance(childId)).toBe(balance)
  })
})

describe('Review 5 · editing only the reason of a corrected adjustment keeps the balance (B02)', () => {
  it('every line of an adjustment exposes the current total, so a note-only edit changes nothing', () => {
    const f = family()
    const { childId } = f.addChild('mirelva', 5)
    const { adjustmentId } = f.ok(f.P, { type: 'adjust', childId, delta: 5, note: 'settle' })
    f.ok(f.P, { type: 'editAdjustment', childId, adjustmentId, revision: 1, delta: 7, note: 'bonus' })
    expect(f.e.balance(childId)).toBe(12)
    const rows = f.e.ledger(f.P, childId, null).rows.filter((r) => r.origin === `adj:${adjustmentId}`)
    expect(rows.map((r) => r.currentValue)).toEqual([7, 7])
    // What the edit form sends after changing only the reason, from either line:
    f.ok(f.P, { type: 'editAdjustment', childId, adjustmentId, revision: rows[0].currentRevision!, delta: rows[0].currentValue!, note: 'agreed' })
    expect(f.e.balance(childId)).toBe(12)
    f.ok(f.P, { type: 'voidAdjustment', childId, adjustmentId, revision: 3 })
    expect(f.e.balance(childId)).toBe(5)
  })
})

describe('Review 6 · a long history can be restored (B07)', () => {
  it('40 reviewed tasks round-trip into an empty installation, with balances and the next alarm', () => {
    const f = family()
    const { childId } = f.addChild()
    for (let n = 0; n < 40; n++) {
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      const t = f.active(childId)
      f.advance(3 * MIN)
      f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })
    }
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    f.flush() // queued pushes are not part of an export
    const body = JSON.stringify(f.e.exportData())
    expect(body.length).toBeGreaterThan(64_000) // larger than the old request limit
    const e2 = new Engine(nodeDb(), { now: () => f.now })
    e2.init()
    e2.importData(JSON.parse(body))
    expect(e2.balance(childId)).toBe(f.e.balance(childId))
    expect(e2.verifyLedger().every((r) => r.ok)).toBe(true)
    expect(e2.nextWake()).toBe(f.e.nextWake())
  })

  it('a copy whose balances do not match is refused and nothing is restored', () => {
    const f = family()
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'adjust', childId, delta: 3, note: '' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    dump.tables.movements[1].balance_after += 100
    const db2 = nodeDb()
    const e2 = new Engine(db2, { now: () => f.now })
    e2.init()
    expect(() => e2.importData(dump)).toThrow('importInvalid')
    expect(db2.all('SELECT * FROM children')).toHaveLength(0)
  })
})

describe('Review 10 · the "cannot be alerted" notice ends when the app opens the task (C02)', () => {
  it('opening the task clears deliveryImpossible for that attempt', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.e.setSubscription(C, null)
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    expect(f.parentState().notices.map((n) => n.kind)).toContain('deliveryImpossible')
    f.advance(1000)
    f.online.add(C.deviceId)
    f.e.ack(C, { taskId: f.active(childId).id, attempt: 1, kind: 'opened' })
    expect(f.parentState().notices.map((n) => n.kind)).not.toContain('deliveryImpossible')
  })
})

describe('Review · scheduling with "also update the saved task" is one operation', () => {
  it('a refused time changes nothing; a valid one updates the template and schedules the edited copy', () => {
    const f = family()
    const { childId } = f.addChild()
    const { templateId } = f.ok(f.P, { type: 'saveTemplate', ...breakfast })
    const edited = { ...breakfast, durationMs: 8 * MIN, templateId }
    expect(f.e.execute(f.P, 'key-time-in-past', { type: 'schedule', childId, kind: 'task', task: edited, date: '2026-12-20', time: '09:00', updateTemplate: true })).toMatchObject({ error: { code: 'timeInPast' } })
    expect(f.parentState().templates.find((x) => x.id === templateId)?.durationMs).toBe(10 * MIN)
    f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: edited, date: '2026-12-21', time: '09:00', updateTemplate: true })
    expect(f.parentState().templates.find((x) => x.id === templateId)?.durationMs).toBe(8 * MIN)
  })
})

// ── Second independent review (19 December 2026) ────────────────────────────

describe('Review 2.2 · an old form cannot undo a newer correction (B02)', () => {
  it('an adjustment edit stating an old revision is refused with the current values', () => {
    const f = family()
    const { childId } = f.addChild('mirelva', 5)
    const { adjustmentId } = f.ok(f.P, { type: 'adjust', childId, delta: 7, note: 'settle' })
    // The form opens at revision 1; another session changes the total to 9.
    f.ok(f.P, { type: 'editAdjustment', childId, adjustmentId, revision: 1, delta: 9, note: 'bonus' })
    expect(f.e.balance(childId)).toBe(14)
    const stale = f.e.execute(f.P, 'stale-form-key-1', { type: 'editAdjustment', childId, adjustmentId, revision: 1, delta: 7, note: 'agreed' })
    expect(stale).toMatchObject({ error: { code: 'entryChanged', params: { revision: 2, value: 9, note: 'bonus' } } })
    expect(f.e.balance(childId)).toBe(14)
    expect(f.err(f.P, { type: 'voidAdjustment', childId, adjustmentId, revision: 1 })).toBe('entryChanged')
    f.ok(f.P, { type: 'editAdjustment', childId, adjustmentId, revision: 2, delta: 9, note: 'agreed' })
    expect(f.e.balance(childId)).toBe(14)
  })

  it('a review correction or note edit stating an old revision is refused', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    const seen = f.versionOf(t.id) // what an old form saw
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: seen, decision: 'reject' })
    const balance = f.e.balance(childId)
    expect(f.err(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: seen, decision: 'approve' })).toBe('entryChanged')
    expect(f.err(f.P, { type: 'editNote', childId, taskId: t.id, version: seen, note: 'talk' })).toBe('entryChanged')
    expect(f.err(f.P, { type: 'voidEvaluation', childId, taskId: t.id, version: seen })).toBe('entryChanged')
    expect(f.e.balance(childId)).toBe(balance)
  })
})

describe('Review 2.4 · a short extension after a failed time-up push gives one final alert (C05)', () => {
  it('one checkTaskParent and one timeUpChild for the new deadline', () => {
    const { f, t, childId, C } = running()
    f.advance(9 * MIN + 59_000)
    f.setAnswer(() => 503)
    f.advance(6_000)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 10.5 * MIN })
    f.setAnswer(() => 201)
    f.advance(31_000)
    expect(f.sentKinds(f.P.deviceId).filter((k) => k === 'checkTaskParent')).toHaveLength(1)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'timeUpChild')).toHaveLength(1)
  })

  it('pausing and resuming after the deadline does not repeat it', () => {
    const { f, t, childId, C } = running()
    f.advance(10 * MIN + 1000)
    f.ok(f.P, { type: 'pause', taskId: t.id, version: f.active(childId).version })
    f.advance(MIN)
    f.ok(f.P, { type: 'resume', taskId: t.id, version: f.active(childId).version })
    f.advance(MIN)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'timeUpChild')).toHaveLength(1)
  })
})

describe('Review 2.5 · a late alarm sends only the reminder that matches the time left (C01)', () => {
  it('with 20 s left only the 30-second reminder goes out', () => {
    const { f, C } = running()
    f.jump(9 * MIN + 40_000)
    f.e.runDue()
    f.flush()
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'warn30'])
  })
})

describe('Review 2.6 · delivery notices end with the attempt (C02)', () => {
  for (const close of ['cancel', 'restart', 'evaluate'] as const) {
    it(`${close} clears the "cannot alert" notice and its queued push`, () => {
      const f = family()
      const { childId, C } = f.addChild()
      f.e.setSubscription(C, null)
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      const t = f.active(childId)
      if (close === 'evaluate') f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision: 'approve' })
      else f.ok(f.P, { type: close, taskId: t.id, version: t.version })
      f.flush()
      const left = f.parentState().notices.filter((n) => n.kind === 'deliveryImpossible')
      // A restart is a new attempt that still cannot alert the child: only its own notice remains.
      expect(left).toHaveLength(close === 'restart' ? 1 : 0)
      if (close !== 'restart') expect(f.sentKinds(f.P.deviceId)).not.toContain('deliveryImpossible')
    })
  }
})

describe('Review 2.7 · an incomplete copy is refused (B07)', () => {
  const dumpWith = () => {
    const f = family()
    const { childId } = f.addChild()
    f.ok(f.P, { type: 'adjust', childId, delta: 7, note: 'bonus' })
    return JSON.parse(JSON.stringify(f.e.exportData()))
  }
  const restoreInto = (dump: unknown) => {
    const db = nodeDb()
    const e = new Engine(db, { now: () => Date.UTC(2026, 11, 21, 9) })
    e.init()
    let code = ''
    try {
      e.importData(dump as Parameters<Engine['importData']>[0])
    } catch (err) {
      code = (err as { code?: string }).code ?? 'thrown'
    }
    return { code, children: db.all('SELECT * FROM children').length }
  }

  it('without the movements table', () => {
    const d = dumpWith()
    delete d.tables.movements
    expect(restoreInto(d)).toEqual({ code: 'importInvalid', children: 0 })
  })

  it('with a profile whose opening entry is missing', () => {
    const d = dumpWith()
    d.tables.movements = []
    expect(restoreInto(d)).toEqual({ code: 'importInvalid', children: 0 })
  })

  it('with an adjustment whose ledger lines are missing', () => {
    const d = dumpWith()
    d.tables.movements = d.tables.movements.filter((m: { kind: string }) => m.kind === 'opening')
    expect(restoreInto(d)).toEqual({ code: 'importInvalid', children: 0 })
  })

  it('a complete copy is still restored', () => {
    expect(restoreInto(dumpWith())).toEqual({ code: '', children: 1 })
  })
})

// ── Third independent review (19 December 2026) ─────────────────────────────

describe('Review 3.1 · a correction names the child on screen (A11, B02)', () => {
  it('an entry of another child is refused and no balance moves', () => {
    const f = family()
    const nina = f.addChild('nevira', 5).childId
    const tom = f.addChild('brumor', 7).childId
    const { adjustmentId } = f.ok(f.P, { type: 'adjust', childId: nina, delta: 9, note: 'extrahelp' })
    // The form of Nina's entry, sent while the screen shows Tom.
    expect(f.err(f.P, { type: 'editAdjustment', childId: tom, adjustmentId, revision: 1, delta: 10, note: 'extrahelp' })).toBe('wrongChild')
    expect(f.err(f.P, { type: 'voidAdjustment', childId: tom, adjustmentId, revision: 1 })).toBe('wrongChild')
    expect([f.e.balance(nina), f.e.balance(tom)]).toEqual([14, 7])
  })

  it('the same holds for review corrections', () => {
    const { f, t, childId } = running()
    const other = f.addChild('brumor', 7).childId
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    const v = f.versionOf(t.id)
    expect(f.err(f.P, { type: 'reviseEvaluation', childId: other, taskId: t.id, version: v, decision: 'reject' })).toBe('wrongChild')
    expect(f.err(f.P, { type: 'editNote', childId: other, taskId: t.id, version: v, note: 'good' })).toBe('wrongChild')
    expect(f.err(f.P, { type: 'voidEvaluation', childId: other, taskId: t.id, version: v })).toBe('wrongChild')
    expect(f.e.balance(other)).toBe(7)
  })
})

describe('Review 3.2 · a copy missing a review or a task line is refused (B07)', () => {
  const evaluatedDump = () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve', note: 'Boa!' })
    return { f, dump: JSON.parse(JSON.stringify(f.e.exportData())) }
  }
  const restore = (dump: unknown, now: number) => {
    const db = nodeDb()
    const e = new Engine(db, { now: () => now })
    e.init()
    let code = ''
    try {
      e.importData(dump as Parameters<Engine['importData']>[0])
    } catch (err) {
      code = (err as { code?: string }).code ?? 'thrown'
    }
    return { code, children: db.all('SELECT * FROM children').length }
  }

  for (const table of ['movements', 'evaluations'] as const) {
    it(`without the last row of ${table}`, () => {
      const { f, dump } = evaluatedDump()
      dump.tables[table].pop()
      expect(restore(dump, f.now)).toEqual({ code: 'importInvalid', children: 0 })
    })
  }

  it('with a ledger line whose entry belongs to another child', () => {
    const f = family()
    const a = f.addChild('nevira', 5).childId
    const b = f.addChild('brumor', 7).childId
    f.ok(f.P, { type: 'adjust', childId: a, delta: 2, note: '' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    const adj = dump.tables.adjustments.find((x: { kind: string }) => x.kind === 'manual')
    adj.child_id = b
    expect(restore(dump, f.now)).toEqual({ code: 'importInvalid', children: 0 })
  })

  it('neutral, corrected, deleted and closed-period reviews still restore', () => {
    const f = family()
    const { childId } = f.addChild()
    const review = (decision: 'approve' | 'reject' | 'neutral') => {
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      const t = f.active(childId)
      f.advance(3 * MIN)
      f.ok(f.P, { type: 'evaluate', taskId: t.id, version: t.version, decision })
      return t.id
    }
    review('neutral')
    const corrected = review('approve')
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: corrected, version: f.versionOf(corrected), decision: 'reject' })
    const deleted = review('approve')
    f.ok(f.P, { type: 'voidEvaluation', childId, taskId: deleted, version: f.versionOf(deleted) })
    const early = review('approve')
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
    f.ok(f.P, { type: 'resetNow', childId })
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: early, version: f.versionOf(early), decision: 'reject' })
    f.flush()
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(restore(dump, f.now)).toEqual({ code: '', children: 1 })
  })
})

describe('Review 3.3 · two note edits from the same version do not overwrite each other (B02, B03)', () => {
  it('the second is refused and the newer note stays; no points move', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve', note: 'Boa!' })
    const seen = f.versionOf(t.id)
    const balance = f.e.balance(childId)
    f.ok(f.P, { type: 'editNote', childId, taskId: t.id, version: seen, note: 'Excelente trabalho!' })
    expect(f.run(f.P, { type: 'editNote', childId, taskId: t.id, version: seen, note: 'talk' })).toMatchObject({ error: { code: 'entryChanged' } })
    expect(f.childOf(childId).lastResult?.note).toBe('Excelente trabalho!')
    expect(f.e.balance(childId)).toBe(balance)
  })
})

describe('Review 3.4 · a reminder switched off is not sent on a retry (C01)', () => {
  for (const which of ['warn120', 'warn30'] as const) {
    it(which, () => {
      const { f, C } = running()
      f.advance((which === 'warn120' ? 8 : 9.5) * MIN - 1000)
      f.setAnswer(() => 503)
      f.advance(1000)
      f.setAnswer(() => 201)
      f.ok(f.P, { type: 'setSettings', [which]: false })
      f.advance(10_000)
      expect(f.sentKinds(C.deviceId)).not.toContain(which)
      f.advance(2 * MIN)
      expect(f.sentKinds(C.deviceId)).toContain('timeUpChild') // the final alert stays
    })
  }
})

describe('Review 3.5 · a refused reminder is given at the threshold of a new deadline (C01, C05)', () => {
  it('sent once at 18 minutes after extending to 20', () => {
    const { f, t, childId, C } = running()
    f.advance(8 * MIN - 1000)
    f.setAnswer(() => 503)
    f.advance(1000)
    f.setAnswer(() => 201)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 20 * MIN })
    f.advance(10 * MIN - 1000)
    expect(f.sentKinds(C.deviceId)).not.toContain('warn120')
    f.advance(2000)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'warn120')).toHaveLength(1)
  })

  it('a reminder already accepted is not repeated after an extension', () => {
    const { f, t, childId, C } = running()
    f.advance(8 * MIN + 1000) // warn120 accepted
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.active(childId).version, durationMs: 20 * MIN })
    f.advance(12 * MIN)
    expect(f.sentKinds(C.deviceId).filter((k) => k === 'warn120')).toHaveLength(1)
  })
})

// ── Fourth independent review (19 December 2026) ────────────────────────────

const finals = (f: ReturnType<typeof family>, C: { deviceId: string }) => [
  f.sentKinds(C.deviceId).filter((k) => k === 'timeUpChild').length,
  f.sentKinds(f.P.deviceId).filter((k) => k === 'checkTaskParent').length,
]

describe('Review 4.1 · changing a reminder while the deadline alarm is late keeps the final alerts (C01, C05)', () => {
  it('one final alert per role, no debit', () => {
    const { f, childId, C } = running()
    f.advance(10 * MIN - 1000)
    f.jump(2000) // the clock passes the deadline before the alarm runs
    f.ok(f.P, { type: 'setSettings', warn120: false })
    f.advance(MIN)
    expect(finals(f, C)).toEqual([1, 1])
    expect(f.e.balance(childId)).toBe(5)
  })

  it('changing settings again after the deadline alerted does not repeat it', () => {
    const { f, C } = running()
    f.advance(10 * MIN + 1000)
    f.ok(f.P, { type: 'setSettings', warn30: false })
    f.ok(f.P, { type: 'setSettings', warn30: true })
    f.advance(MIN)
    expect(finals(f, C)).toEqual([1, 1])
  })
})

describe('Review 4.5 · shortening below the time used alerts once (A08, C01)', () => {
  it('one time-up per role, no separate "duration changed", task stays open, no debit', () => {
    const { f, childId, t, C } = running()
    f.advance(8 * MIN)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 4 * MIN })
    f.advance(3 * MIN)
    expect(finals(f, C)).toEqual([1, 1])
    expect(f.sentKinds(C.deviceId)).not.toContain('durationChanged')
    expect(f.active(childId).state).toBe('running')
    expect(f.e.balance(childId)).toBe(5)
  })

  it('shortening to a deadline still ahead keeps "duration changed" and alerts at the new deadline', () => {
    const { f, childId, t, C } = running()
    f.advance(2 * MIN)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: t.version, durationMs: 4 * MIN })
    f.flush()
    expect(f.sentKinds(C.deviceId)).toContain('durationChanged')
    f.advance(3 * MIN)
    expect(finals(f, C)).toEqual([1, 1])
    expect(f.e.balance(childId)).toBe(5)
  })
})

describe('Review 4.4 · switching off a device\'s alerts drops its queued retries (C01, C05)', () => {
  it('no reminder after switching off; the other device keeps its alerts', () => {
    const { f, C, childId } = running()
    const { code } = f.ok(f.P, { type: 'createInvite', childId })
    const other = f.e.pair(code, 'Phone2', 'pt-PT')
    f.ok(f.P, { type: 'confirmDevice', deviceId: other.deviceId })
    f.e.setSubscription({ role: 'child', deviceId: other.deviceId, childId }, fakeSub())
    f.advance(8 * MIN - 1000)
    f.setAnswer(() => 503)
    f.advance(1000)
    f.ok(f.P, { type: 'setDeviceAlerts', deviceId: C.deviceId, alerts: false })
    f.setAnswer(() => 201)
    f.advance(10_000)
    expect(f.sentKinds(C.deviceId)).not.toContain('warn120')
    expect(f.sentKinds(other.deviceId)).toContain('warn120')
  })
})

describe('Review 4.2 · restore checks first lines and compensations (B02, B04, B07)', () => {
  const restore = (dump: unknown, now: number) => {
    const db = nodeDb()
    const e = new Engine(db, { now: () => now })
    e.init()
    let code = ''
    try {
      e.importData(dump as Parameters<Engine['importData']>[0])
    } catch (err) {
      code = (err as { code?: string }).code ?? 'thrown'
    }
    return { code, children: db.all('SELECT * FROM children').length, balance: code ? null : e.balance((db.all<{ id: string }>('SELECT id FROM children')[0] ?? { id: '' }).id) }
  }
  const closedPeriodCorrection = () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    f.advance(MIN)
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
    f.ok(f.P, { type: 'resetNow', childId })
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' })
    expect(f.e.balance(childId)).toBe(0)
    return { f, dump: JSON.parse(JSON.stringify(f.e.exportData())) }
  }

  it('the complete copy restores with balance 0', () => {
    const { f, dump } = closedPeriodCorrection()
    expect(restore(dump, f.now)).toEqual({ code: '', children: 1, balance: 0 })
  })

  it('without the compensation line', () => {
    const { f, dump } = closedPeriodCorrection()
    expect(dump.tables.movements.pop().kind).toBe('compensation')
    expect(restore(dump, f.now)).toMatchObject({ code: 'importInvalid', children: 0 })
  })

  it('without the correction line but with its compensation', () => {
    const { f, dump } = closedPeriodCorrection()
    dump.tables.movements = dump.tables.movements.filter((m: { kind: string }) => m.kind !== 'correction')
    expect(restore(dump, f.now)).toMatchObject({ code: 'importInvalid', children: 0 })
  })

  it('a neutral review without its zero line', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'neutral' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(dump.tables.movements.pop().delta).toBe(0)
    expect(restore(dump, f.now)).toMatchObject({ code: 'importInvalid', children: 0 })
  })

  it('a correction made before the period closed needs no compensation', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' })
    f.advance(MIN)
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
    f.ok(f.P, { type: 'resetNow', childId })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(restore(dump, f.now)).toEqual({ code: '', children: 1, balance: 0 })
  })
})

// ── Fifth independent review (19 December 2026) ─────────────────────────────

describe('Review 5.1 · a final alert dropped while it did not apply is sent when the deadline applies again (C01, C05)', () => {
  for (const first of [201, 503]) {
    it(`pause and resume after the parent's push got ${first}: one accepted alert per device`, () => {
      const { f, t, childId, C } = running()
      f.advance(10 * MIN - 1000)
      f.setAnswer((p) => (p.deviceId === f.P.deviceId ? first : 201))
      f.advance(2000)
      f.ok(f.P, { type: 'pause', taskId: t.id, version: f.versionOf(t.id) })
      f.setAnswer(() => 201)
      f.advance(10_000)
      f.ok(f.P, { type: 'resume', taskId: t.id, version: f.versionOf(t.id) })
      f.advance(MIN)
      expect(finals(f, C)).toEqual([1, 1])
      expect(f.e.balance(childId)).toBe(5)
    })
  }

  it('extending after a refused alert and going back to the same duration alerts the parent once', () => {
    const { f, t, childId, C } = running()
    const minutes = (n: number) => f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.versionOf(t.id), durationMs: n * MIN })
    f.advance(10 * MIN - 1000)
    f.setAnswer((p) => (p.deviceId === f.P.deviceId ? 503 : 201))
    f.advance(2000)
    minutes(15)
    f.setAnswer(() => 201)
    f.advance(10_000)
    minutes(10)
    f.advance(MIN)
    expect(finals(f, C)).toEqual([1, 1])
    expect(f.e.balance(childId)).toBe(5)
  })

  it('a muted device does not get a revived alert', () => {
    const { f, t, C } = running()
    f.advance(10 * MIN - 1000)
    f.setAnswer((p) => (p.deviceId === f.P.deviceId ? 503 : 201))
    f.advance(2000)
    f.ok(f.P, { type: 'pause', taskId: t.id, version: f.versionOf(t.id) })
    f.ok(f.P, { type: 'setDeviceAlerts', deviceId: f.P.deviceId, alerts: false })
    f.setAnswer(() => 201)
    f.ok(f.P, { type: 'resume', taskId: t.id, version: f.versionOf(t.id) })
    f.advance(MIN)
    expect(finals(f, C)).toEqual([1, 0])
  })
})

describe('Review 5.4 · a replaced "duration changed" is not retried (A08, C05)', () => {
  it('after a failed extension and a shortening past the time used, the child gets only the time-up', () => {
    const { f, t, childId, C } = running()
    f.advance(8 * MIN)
    f.setAnswer(() => 503)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.versionOf(t.id), durationMs: 12 * MIN })
    f.flush()
    f.advance(1000)
    f.setAnswer(() => 201)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.versionOf(t.id), durationMs: 4 * MIN })
    f.advance(10_000)
    expect(f.sentKinds(C.deviceId).slice(2)).toEqual(['timeUpChild'])
    expect(f.sentKinds(f.P.deviceId)).toEqual(['checkTaskParent'])
    expect(f.e.balance(childId)).toBe(5)
  })

  it('a pause without a new duration keeps a pending "duration changed"', () => {
    const { f, t, C } = running()
    f.advance(2 * MIN)
    f.setAnswer(() => 503)
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.versionOf(t.id), durationMs: 12 * MIN })
    f.flush()
    f.ok(f.P, { type: 'pause', taskId: t.id, version: f.versionOf(t.id) })
    f.setAnswer(() => 201)
    f.advance(MIN)
    expect(f.sentKinds(C.deviceId)).toContain('durationChanged')
  })
})

describe('Review 5.2 · each later period needs its reset line (B04, B07)', () => {
  const resetCopy = () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    f.advance(MIN)
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
    f.ok(f.P, { type: 'resetNow', childId })
    return { f, childId }
  }
  const restore = (dump: unknown, now: number) => {
    const db = nodeDb()
    const e = new Engine(db, { now: () => now })
    e.init()
    try {
      e.importData(dump as Parameters<Engine['importData']>[0])
      const id = db.all<{ id: string }>('SELECT id FROM children')[0].id
      return { code: '', balance: e.balance(id) }
    } catch (err) {
      return { code: (err as { code?: string }).code ?? 'thrown', children: db.all('SELECT * FROM children').length }
    }
  }

  it('without the reset line the copy is refused', () => {
    const { f } = resetCopy()
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(dump.tables.movements.pop().kind).toBe('reset')
    expect(restore(dump, f.now)).toEqual({ code: 'importInvalid', children: 0 })
  })

  it('a reset to zero followed by a new base for the future still restores', () => {
    const { f } = resetCopy()
    f.advance(MIN)
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 3 })
    expect(restore(JSON.parse(JSON.stringify(f.e.exportData())), f.now)).toEqual({ code: '', balance: 0 })
  })

  it('two resets in a row restore, each period with its own line', () => {
    const { f, childId } = resetCopy()
    f.advance(MIN)
    f.ok(f.P, { type: 'resetNow', childId })
    expect(restore(JSON.parse(JSON.stringify(f.e.exportData())), f.now)).toEqual({ code: '', balance: 0 })
  })
})

describe('Review 5.3 · a correction and a reset in the same millisecond (B02, B04, B07)', () => {
  for (const gap of [0, 1]) {
    it(`correction before the reset, ${gap} ms apart, restores with balance 0`, () => {
      const { f, t, childId } = running()
      f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
      f.advance(MIN)
      f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
      f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' })
      f.advance(gap)
      f.ok(f.P, { type: 'resetNow', childId })
      const db = nodeDb()
      const e = new Engine(db, { now: () => f.now })
      e.init()
      e.importData(JSON.parse(JSON.stringify(f.e.exportData())))
      expect(e.balance(childId)).toBe(0)
    })
  }

  it('a correction after the reset in the same millisecond still needs its compensation', () => {
    const { f, t, childId } = running()
    f.ok(f.P, { type: 'evaluate', taskId: t.id, version: f.active(childId).version, decision: 'approve' })
    f.advance(MIN)
    f.ok(f.P, { type: 'setPolicy', mode: 'manual', base: 0 })
    f.ok(f.P, { type: 'resetNow', childId })
    f.ok(f.P, { type: 'reviseEvaluation', childId, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' })
    const dump = JSON.parse(JSON.stringify(f.e.exportData()))
    expect(dump.tables.movements.pop().kind).toBe('compensation')
    const db = nodeDb()
    const e = new Engine(db, { now: () => f.now })
    e.init()
    expect(() => e.importData(dump)).toThrow('importInvalid')
    expect(db.all('SELECT * FROM children')).toHaveLength(0)
  })
})

// ── Sixth independent review (19 December 2026) ─────────────────────────────

function withTap(ms = 10 * MIN) {
  const f = family()
  const { childId, C } = f.addChild()
  f.ok(f.P, { type: 'startTask', childId, task: { ...breakfast, durationMs: ms } })
  const t = f.active(childId)
  let n = 0
  const tap = () => f.ok(C, { type: 'declare', taskId: t.id, attempt: t.attempt, declarationId: `tap-${++n}`, tapAt: f.now, delayMs: 0 })
  const action = (type: 'restart' | 'returnTask') => f.ok(f.P, { type, taskId: t.id, version: f.versionOf(t.id) })
  const open = () => f.e.ack(C, { taskId: t.id, attempt: t.attempt, kind: 'opened' })
  return { f, childId, C, t, tap, action, open }
}

describe('Review 6.1 · a start or restart retried after the time is up is dropped (C01, C05)', () => {
  for (const kind of ['start', 'restarted'] as const) {
    it(`${kind}: the child gets only "time is up"`, () => {
      const { f, C, action } = withTap(30_000)
      if (kind === 'restarted') action('restart')
      const zero = f.now
      f.setAnswer((p) => (p.payload.kind === kind && f.now - zero < 30_000 ? 503 : 201))
      f.flush()
      f.advance(36_000)
      expect(f.sentKinds(C.deviceId)).toEqual(['timeUpChild'])
    })
  }

  it('a start that fails once still goes out while there is time, before "time is up"', () => {
    const { f, C } = withTap(30_000)
    f.setAnswer(() => 503)
    f.flush()
    f.setAnswer(() => 201)
    f.advance(36_000)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'timeUpChild'])
  })
})

describe('Review 6.2 · a replaced request or return is not announced again (C05)', () => {
  it('an old "done" retry is dropped when the parent sends the task back', () => {
    const { f, open, tap, action } = withTap()
    open()
    f.advance(MIN)
    f.setAnswer((p) => (p.payload.kind === 'declared' ? 503 : 201))
    tap()
    f.flush()
    f.advance(6000)
    f.setAnswer(() => 201)
    action('returnTask')
    f.advance(15_000)
    tap()
    f.advance(30_000)
    expect(f.sentKinds(f.P.deviceId)).toEqual(['declared'])
  })

  it('an old "keep going" retry is dropped when the child taps again', () => {
    const { f, open, tap, action, C } = withTap()
    open()
    f.advance(MIN)
    tap()
    f.advance(1000)
    f.setAnswer((p) => (p.payload.kind === 'returned' ? 503 : 201))
    action('returnTask')
    f.flush()
    f.advance(8000)
    f.setAnswer(() => 201)
    tap()
    f.advance(3000)
    action('returnTask')
    f.advance(30_000)
    expect(f.sentKinds(C.deviceId)).toEqual(['start', 'returned'])
  })

  it('two requests that were each current both reach the parent', () => {
    const { f, open, tap, action } = withTap()
    open()
    f.advance(MIN)
    tap()
    f.advance(10_000)
    action('returnTask')
    f.advance(MIN)
    tap()
    f.advance(10_000)
    expect(f.sentKinds(f.P.deviceId)).toEqual(['declared', 'declared'])
  })
})

describe('Review 6.3 · a valid tap ends the "no confirmation" notice (C02, C03)', () => {
  it('the tap records opening and the notice closes', () => {
    const { f, tap, childId } = withTap()
    f.advance(31_000)
    expect(f.parentState().notices.map((n) => n.kind)).toContain('noConfirm')
    tap()
    f.flush()
    expect(f.active(childId).state).toBe('awaiting')
    expect(f.active(childId).openedAt).not.toBeNull()
    expect(f.parentState().notices.map((n) => n.kind)).not.toContain('noConfirm')
  })

  it('a tap from an old attempt does not close the notice of the current one', () => {
    const { f, action, C, t, childId } = withTap()
    action('restart')
    f.advance(31_000)
    expect(f.parentState().notices.map((n) => n.kind)).toContain('noConfirm')
    // A tap still queued from attempt 1 arrives during attempt 2.
    f.e.execute(C, 'old-attempt-tap-key', { type: 'declare', taskId: t.id, attempt: 1, declarationId: 'tap-old', tapAt: f.now, delayMs: 0 })
    expect(f.active(childId).state).toBe('running')
    expect(f.parentState().notices.map((n) => n.kind)).toContain('noConfirm')
  })
})

// ── Seventh independent review (20 December 2026) ───────────────────────────

describe('Review 7.1 · the debit never exceeds the amount the parent confirmed (A04, A10)', () => {
  for (const delay of [0, 1, 2]) {
    it(`reject confirmed at −2 and received ${delay} ms later`, () => {
      const f = family()
      const { childId } = f.addChild()
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      const t = f.active(childId)
      f.advance(20 * MIN - 1)
      const cmd = { type: 'evaluate' as const, taskId: t.id, version: f.versionOf(t.id), decision: 'reject' as const, expectedPoints: -2 }
      f.advance(delay)
      const r = f.run(f.P, cmd)
      if (delay <= 1) expect(f.e.balance(childId)).toBe(3)
      else {
        expect(r).toMatchObject({ error: { code: 'pointsChanged', params: { points: -4 } } })
        expect(f.e.balance(childId)).toBe(5)
        expect(f.active(childId).state).toBe('running')
        // The parent confirms the new amount explicitly.
        f.ok(f.P, { ...cmd, version: f.versionOf(t.id), expectedPoints: -4 })
        expect(f.e.balance(childId)).toBe(1)
      }
    })
  }

  it('an evaluation without the confirmed points (an outdated app) is refused and changes nothing', () => {
    const { f, t, childId } = running()
    f.advance(5 * MIN)
    const before = f.active(childId)
    const r = f.e.execute(f.P, 'outdated-app-key', { type: 'evaluate', taskId: t.id, version: before.version, decision: 'approve' } as never)
    expect(r).toMatchObject({ error: { code: 'updateRequired' } })
    expect(f.e.balance(childId)).toBe(5)
    expect(f.active(childId).state).toBe('running')
    expect(f.active(childId).segments).toEqual(before.segments)
  })

  it('in a routine, a refused amount does not start the next step', () => {
    const f = family()
    const { childId } = f.addChild()
    const routineId = f.ok(f.P, { type: 'saveRoutine', name: 'Morning', steps: [breakfast, teeth] }).routineId
    f.ok(f.P, { type: 'startRoutine', childId, routineId })
    const t = f.active(childId)
    f.advance(21 * MIN) // past twice the time: rejecting costs 4, the screen had shown 2
    const r = f.run(f.P, { type: 'evaluate', taskId: t.id, version: f.versionOf(t.id), decision: 'reject', expectedPoints: -2, next: true })
    expect(r).toMatchObject({ error: { code: 'pointsChanged' } })
    expect(f.active(childId).id).toBe(t.id)
  })
})

describe('Review 7.2 · a tap from before the parent said "keep going" does not rewind the clock (A06, C03)', () => {
  const twoDevices = () => {
    const f = family()
    const { childId, C } = f.addChild()
    const { code } = f.ok(f.P, { type: 'createInvite', childId })
    const { deviceId } = f.e.pair(code, 'second', 'pt-PT')
    f.ok(f.P, { type: 'confirmDevice', deviceId })
    const B: Actor = { role: 'child', deviceId, childId }
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const t = f.active(childId)
    const tap = (who: Actor, id: string, at: number, round?: number) =>
      f.ok(who, { type: 'declare', taskId: t.id, attempt: 1, declarationId: id, tapAt: at, delayMs: f.now - at, ...(round === undefined ? {} : { round }) })
    const sendBack = () => f.ok(f.P, { type: 'returnTask', taskId: t.id, version: f.versionOf(t.id) })
    return { f, childId, C, B, t, tap, sendBack }
  }

  for (const withRound of [true, false]) {
    it(`an offline tap of the earlier round is not used (${withRound ? 'with its round' : 'older app, by its time'})`, () => {
      const { f, childId, C, B, t, tap, sendBack } = twoDevices()
      f.advance(3 * MIN)
      const offline = f.now
      f.advance(MIN)
      expect(f.active(childId).round).toBe(0)
      tap(C, 'online', f.now, 0)
      f.advance(5 * MIN)
      sendBack()
      expect(f.active(childId).round).toBe(1)
      f.advance(3 * MIN)
      const before = f.active(childId)
      const r = tap(B, 'queued', offline, withRound ? 0 : undefined)
      expect(r.status).toBe('stale')
      const after = f.active(childId)
      expect(after.state).toBe('running')
      expect(activeMs(after.segments, f.now)).toBe(7 * MIN)
      expect(f.versionOf(t.id)).toBe(before.version)
      expect(f.e.balance(childId)).toBe(5)
      expect(f.parentState().notices.find((n) => n.kind === 'staleDeclaration')?.params).toMatchObject({ reason: 'returned' })
    })
  }

  it('a genuine offline tap after the return stays reviewable, its time not before the return', () => {
    const { f, childId, C, tap, sendBack } = twoDevices()
    f.advance(4 * MIN)
    tap(C, 'first', f.now, 0)
    f.advance(5 * MIN)
    sendBack()
    f.advance(MIN)
    const actual = f.now
    f.advance(2 * MIN)
    expect(tap(C, 'queued', actual, 1).status).toBe('applied')
    expect(f.active(childId).declaration).toMatchObject({ confidence: 'uncertain', estimateMs: 5 * MIN, receiptMs: 7 * MIN })
  })

  it('a pause or a duration change does not open a new round', () => {
    const { f, childId, C, t, tap } = twoDevices()
    f.advance(2 * MIN)
    f.ok(f.P, { type: 'pause', taskId: t.id, version: f.versionOf(t.id) })
    f.ok(f.P, { type: 'resume', taskId: t.id, version: f.versionOf(t.id) })
    f.ok(f.P, { type: 'changeDuration', taskId: t.id, version: f.versionOf(t.id), durationMs: 12 * MIN })
    expect(f.active(childId).round).toBe(0)
    f.advance(MIN)
    expect(tap(C, 'after-pause', f.now - 30_000, 0).status).toBe('applied')
  })
})

// ── Eighth independent review (20 December 2026) ────────────────────────────

describe('Review 8 · the parent\'s "keep going" is found by the tap, not by the latest resume (A06, A07, C03)', () => {
  const setup = () => {
    const f = family()
    const { childId, C } = f.addChild()
    const { code } = f.ok(f.P, { type: 'createInvite', childId })
    const { deviceId } = f.e.pair(code, 'second', 'pt-PT')
    f.ok(f.P, { type: 'confirmDevice', deviceId })
    const B: Actor = { role: 'child', deviceId, childId }
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const t = f.active(childId)
    const tap = (who: Actor, id: string, at: number, round?: number) =>
      f.ok(who, { type: 'declare', taskId: t.id, attempt: 1, declarationId: id, tapAt: at, delayMs: f.now - at, ...(round === undefined ? {} : { round }) })
    const action = (type: 'pause' | 'resume' | 'returnTask') => f.ok(f.P, { type, taskId: t.id, version: f.versionOf(t.id) })
    return { f, childId, C, B, tap, action }
  }

  for (const round of [1, undefined]) {
    it(`8.1 a pause and resume after the return keep a valid tap's time (round ${round ?? 'absent'})`, () => {
      const { f, childId, C, tap, action } = setup()
      f.advance(4 * MIN)
      tap(C, 'first', f.now, 0)
      f.advance(MIN)
      action('returnTask')
      f.advance(5 * MIN)
      const at = f.now // 9 active minutes
      f.advance(2 * MIN)
      action('pause')
      f.advance(2 * MIN)
      action('resume')
      f.advance(MIN) // 12 active minutes
      expect(tap(C, 'offline', at, round).status).toBe('applied')
      const t = f.active(childId)
      expect(t.declaration).toMatchObject({ confidence: 'uncertain', estimateMs: 9 * MIN, receiptMs: 12 * MIN })
      expect(t.frozenMs).toBe(9 * MIN)
      expect(f.e.balance(childId)).toBe(5)
    })
  }

  for (const round of [0, undefined]) {
    it(`8.2 a first tap received during a pause still marks the round (old tap round ${round ?? 'absent'})`, () => {
      const { f, childId, C, B, tap, action } = setup()
      f.advance(3 * MIN)
      const old = f.now
      f.advance(MIN)
      action('pause')
      f.advance(15_000)
      const seenRunning = f.now
      f.advance(45_000)
      tap(C, 'first', seenRunning, 0)
      expect(f.active(childId).frozenMs).toBe(4 * MIN)
      f.advance(MIN)
      action('returnTask')
      f.advance(3 * MIN)
      expect(tap(B, 'earlier', old, round).status).toBe('stale')
      const t = f.active(childId)
      expect(t.state).toBe('running')
      expect(activeMs(t.segments, f.now)).toBe(7 * MIN)
    })
  }

  it('after two returns and pauses in between, the last valid tap keeps its time', () => {
    const { f, childId, C, tap, action } = setup()
    for (let r = 0; r < 2; r++) {
      f.advance(MIN)
      tap(C, `done-${r}`, f.now, r)
      f.advance(MIN)
      action('returnTask')
      f.advance(MIN)
      action('pause')
      f.advance(MIN)
      action('resume')
    }
    expect(f.active(childId).round).toBe(2)
    f.advance(MIN)
    const at = f.now
    f.advance(MIN)
    expect(tap(C, 'last', at, 2).status).toBe('applied')
    expect(f.active(childId).frozenMs).toBe(5 * MIN)
  })
})

// ── review-01 with the independent reviewer (20 December 2026) ──────────────

describe('review-01 F2 · a "gone" answer for an old subscription keeps the new one (C01, C05)', () => {
  for (const status of [404, 410]) {
    it(`${status} for the subscription a send went to, after the device installed another`, () => {
      const f = family()
      const { childId, C } = f.addChild()
      f.ok(f.P, { type: 'startTask', childId, task: breakfast })
      const batch = f.e.takeDeliveries().filter((p) => p.deviceId === C.deviceId)
      expect(batch).toHaveLength(1)
      const fresh = fakeSub()
      f.e.setSubscription(C, fresh) // arrives while the send is awaited
      f.e.deliveryOutcome(batch[0].id, status, batch[0].subscription.endpoint)
      expect(f.parentState().devices.find((d) => d.id === C.deviceId)!.push).toBe('on')
      // Later alerts reach the device through the new subscription.
      f.advance(8 * MIN)
      const later = f.sent.filter((p) => p.deviceId === C.deviceId)
      expect(later.map((p) => p.payload.kind)).toContain('warn120')
      expect(later.every((p) => p.subscription.endpoint === fresh.endpoint)).toBe(true)
    })
  }

  it('a "gone" answer for the current subscription still drops it', () => {
    const f = family()
    const { childId, C } = f.addChild()
    f.ok(f.P, { type: 'startTask', childId, task: breakfast })
    const p = f.e.takeDeliveries().find((x) => x.deviceId === C.deviceId)!
    f.e.deliveryOutcome(p.id, 410, p.subscription.endpoint)
    expect(f.parentState().devices.find((d) => d.id === C.deviceId)!.push).toBe('gone')
  })
})
