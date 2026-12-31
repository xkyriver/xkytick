// Test kit: one family engine over in-memory node:sqlite, a controlled clock,
// a simulated push provider and fictional profiles. No network, no real time.

import type { ChildState, Command, ParentState, PushSubscriptionJSON, StepParams } from '../lib/protocol'
import { GUARDIAN_IDS, type GuardianId } from '../lib/guardians'
import type { TermsChange } from '../lib/terms'
import { Engine, type Actor, type OutgoingPush, type PushOutcome } from './engine'
import { nodeDb } from './sqlite-node'
import { activeMs, pointsFor } from '../domain/scoring'

export const MIN = 60_000

type Evaluate = Extract<Command, { type: 'evaluate' }>
/** A command as tests write it: an evaluation may leave out the points the screen would show. */
export type TestCommand = Exclude<Command, Evaluate> | (Omit<Evaluate, 'expectedPoints'> & { expectedPoints?: number })
/** Monday 21 December 2026, 08:00 in Lisbon (UTC in winter). */
export const START = Date.UTC(2026, 11, 21, 8, 0)

export const breakfast: StepParams = { name: 'breakfast', durationMs: 10 * MIN, value: 2 }
export const teeth: StepParams = { name: 'teeth', durationMs: 3 * MIN, value: 1 }
export const dress: StepParams = { name: 'dress', durationMs: 5 * MIN, value: 2 }

let subCounter = 0
export const fakeSub = (): PushSubscriptionJSON => ({
  endpoint: `https://web.push.apple.com/fake-${++subCounter}`,
  keys: { p256dh: 'BFakeP256dhKey', auth: 'FakeAuth' },
})

export function family(opts: { start?: number; opening?: number; childLang?: 'pt-PT' | 'en-US'; parentLang?: 'pt-PT' | 'en-US'; termsChange?: TermsChange } = {}) {
  const db = nodeDb()
  let now = opts.start ?? START
  let n = 0
  const online = new Set<string>()
  const e = new Engine(db, { now: () => now, id: () => `id${String(++n).padStart(4, '0')}`, online: (d) => online.has(d), termsChange: opts.termsChange })
  e.init()
  const pd = e.parentSignIn('google-sub-parent', 'Laptop', opts.parentLang ?? 'pt-PT')
  const P: Actor = { deviceId: pd.deviceId, role: 'parent', childId: null }
  e.setSubscription(P, fakeSub())

  let k = 0
  /** What the simulated push provider answers; default 201. */
  let answer: (p: OutgoingPush) => PushOutcome = () => 201
  const sent: OutgoingPush[] = []

  // Like the parent's screen, an evaluation carries the points shown at that moment,
  // unless the test sets them itself.
  const shown = (cmd: TestCommand): Command => {
    if (cmd.type !== 'evaluate' || typeof cmd.expectedPoints === 'number') return cmd as Command
    const view = (e.state(P) as ParentState).children.map((c) => c.active).find((a) => a?.id === cmd.taskId)
    if (!view) return cmd as Command
    const T =
      view.state === 'awaiting'
        ? cmd.timeBasis === 'receipt' && view.declaration ? view.declaration.receiptMs : view.frozenMs ?? 0
        : activeMs(view.segments, now)
    return { ...cmd, expectedPoints: pointsFor(cmd.decision, T, view.durationMs, view.value) }
  }
  // A retry with the same key resends exactly what was sent the first time.
  const sentWithKey = new Map<string, Command>()
  const run = (actor: Actor, cmd: TestCommand, key?: string) => {
    const k2 = key ?? `test-key-${++k}`
    const memo = `${k2}\n${JSON.stringify(cmd)}`
    const full = sentWithKey.get(memo) ?? shown(cmd)
    sentWithKey.set(memo, full)
    return e.execute(actor, k2, full)
  }
  function ok(actor: Actor, cmd: TestCommand, key?: string): Record<string, any> {
    const r = run(actor, cmd, key)
    if ('error' in r) throw new Error(`${cmd.type} refused: ${JSON.stringify(r.error)}`)
    return (r.ok ?? {}) as Record<string, any>
  }
  function err(actor: Actor, cmd: TestCommand, key?: string): string {
    const r = run(actor, cmd, key)
    if (!('error' in r)) throw new Error(`${cmd.type} was accepted`)
    return r.error.code
  }

  /** Sends every queued push through the simulated provider. */
  function flush(): OutgoingPush[] {
    const out: OutgoingPush[] = []
    for (let i = 0; i < 10; i++) {
      const batch = e.takeDeliveries()
      if (batch.length === 0) break
      for (const p of batch) {
        const status = answer(p)
        e.deliveryOutcome(p.id, status, p.subscription.endpoint)
        if (status !== null && status >= 200 && status < 300) {
          sent.push(p)
          out.push(p)
        }
      }
    }
    return out
  }

  /** Moves the clock to `target`, waking exactly when the object would (alarms on time). */
  function advanceTo(target: number): void {
    for (let guard = 0; guard < 10_000; guard++) {
      const wake = e.nextWake()
      if (wake === null || wake > target) break
      now = Math.max(now, wake)
      e.runDue()
      flush()
    }
    now = target
    e.runDue()
    flush()
  }
  const advance = (ms: number) => advanceTo(now + ms)
  /** Moves the clock without any alarm (object asleep), e.g. a late wake-up. */
  const jump = (ms: number) => {
    now += ms
  }

  const freeGuardian = (): GuardianId => GUARDIAN_IDS.find((g) => !(e.state(P) as ParentState).children.some((c) => c.guardian === g))!
  function addChild(guardian = freeGuardian(), opening = opts.opening ?? 5, lang = opts.childLang ?? 'en-US') {
    const childId = ok(P, { type: 'createChild', guardian, opening }).childId as string
    const code = ok(P, { type: 'createInvite', childId }).code as string
    const dev = e.pair(code, 'Phone', lang)
    ok(P, { type: 'confirmDevice', deviceId: dev.deviceId })
    const C: Actor = { deviceId: dev.deviceId, role: 'child', childId }
    e.setSubscription(C, fakeSub())
    return { childId, C }
  }

  const parentState = () => e.state(P) as ParentState
  const childState = (C: Actor) => e.state(C) as ChildState
  const childOf = (childId: string) => parentState().children.find((c) => c.id === childId)!
  const active = (childId: string) => childOf(childId).active!
  const sentKinds = (deviceId: string) => sent.filter((p) => p.deviceId === deviceId).map((p) => p.payload.kind)
  /** Current version of a task (what a correction after the decision must state). */
  const versionOf = (taskId: string) => e.taskDetail(P, taskId).task.version

  return {
    e,
    versionOf,
    db,
    P,
    get now() {
      return now
    },
    online,
    sent,
    setAnswer: (f: (p: OutgoingPush) => PushOutcome) => {
      answer = f
    },
    run,
    ok,
    err,
    flush,
    advance,
    advanceTo,
    jump,
    addChild,
    parentState,
    childState,
    childOf,
    active,
    sentKinds,
  }
}
