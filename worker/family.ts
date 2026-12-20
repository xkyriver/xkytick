// One Durable Object per family: the authoritative copy of its data and the
// only place that changes it. Requests run one at a time, the engine checks
// versions inside SQLite transactions, and a single alarm drives scheduled
// starts, reminders, deadlines, period resets and push retries. Open screens
// get a "version changed" message over hibernating WebSockets and read the
// new state over HTTP, so no data travels on the socket.

import { DurableObject } from 'cloudflare:workers'
import type { Command, CommandResult, Lang, LedgerPage, ResultView, StateView, StatsResponse, TaskDetail } from '../src/lib/protocol'
import type { Db, SqlValue } from '../src/server/db'
import { DomainError } from '../src/server/db'
import { Engine, type Actor } from '../src/server/engine'
import { sendPush } from './push'

export type Reply<T> = { ok: T } | { error: { code: string; params?: Record<string, unknown> }; status: number }

function doDb(storage: DurableObjectStorage): Db {
  const sql = storage.sql
  return {
    all: <T,>(q: string, ...p: SqlValue[]) => sql.exec(q, ...p).toArray() as T[],
    run: (q: string, ...p: SqlValue[]) => {
      sql.exec(q, ...p)
    },
    tx: <T,>(fn: () => T): T => storage.transactionSync(fn),
  } as Db
}

const statusOf = (code: string) =>
  code === 'notFound' ? 404 : code === 'forbidden' || code === 'notAuthorized' ? 403 : code === 'signedOut' ? 401 : code === 'tooManyAttempts' ? 429 : code === 'notEmpty' ? 409 : code === 'importNewer' ? 409 : 400

function guard<T>(fn: () => T): Reply<T> {
  try {
    return { ok: fn() }
  } catch (e) {
    if (e instanceof DomainError) return { error: { code: e.code, params: e.params }, status: statusOf(e.code) }
    console.error('family request failed', e instanceof Error ? e.message : 'unknown')
    return { error: { code: 'unexpected' }, status: 500 }
  }
}

export class FamilyObject extends DurableObject<Env> {
  private engine: Engine

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.engine = new Engine(doDb(ctx.storage), {
      now: () => Date.now(),
      online: (deviceId) => this.ctx.getWebSockets(deviceId).length > 0,
    })
    ctx.blockConcurrencyWhile(async () => {
      this.engine.init()
      // After a restart, recover the next action from storage.
      await this.arm()
    })
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  // ── Alarm: jobs and pushes ────────────────────────────────────────────────

  /** Sets the single alarm to the earliest pending job or delivery. */
  private async arm(): Promise<void> {
    const next = this.engine.nextWake()
    if (next === null) {
      await this.ctx.storage.deleteAlarm()
      return
    }
    const current = await this.ctx.storage.getAlarm()
    const at = Math.max(next, Date.now())
    if (current === null || current > at || current < Date.now() - 1000) await this.ctx.storage.setAlarm(at)
  }

  async alarm(): Promise<void> {
    let changed = this.engine.runDue()
    for (let round = 0; round < 5; round++) {
      const batch = this.engine.takeDeliveries()
      if (batch.length === 0) break
      const results = await Promise.all(batch.map((p) => sendPush(p, this.env)))
      // Each result names the subscription it was sent to (one may have changed meanwhile).
      batch.forEach((p, i) => this.engine.deliveryOutcome(p.id, results[i], p.subscription.endpoint))
      changed = true
    }
    if (changed) this.broadcast()
    // A failure before this point leaves the alarm to be retried by the runtime.
    await this.ctx.storage.deleteAlarm()
    await this.arm()
  }

  /** After a write: let open screens refresh and make sure the alarm covers new work. */
  private async afterWrite(): Promise<void> {
    this.broadcast()
    await this.arm()
  }

  private broadcast(): void {
    const msg = JSON.stringify({ type: 'version', version: this.engine.version() })
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(msg)
      } catch {
        // closed meanwhile
      }
    }
  }

  private closeDevice(deviceId: string): void {
    for (const ws of this.ctx.getWebSockets(deviceId)) {
      try {
        ws.close(4001, 'revoked')
      } catch {
        // already closed
      }
    }
  }

  // ── Sessions ──────────────────────────────────────────────────────────────

  private actor(deviceId: string): { actor: Actor; pending: boolean } | null {
    return this.engine.actorFor(deviceId)
  }

  async whoami(deviceId: string): Promise<{ role: 'parent' | 'child'; pending: boolean } | null> {
    const a = this.actor(deviceId)
    return a ? { role: a.actor.role, pending: a.pending } : null
  }

  async parentSignIn(sub: string, label: string, lang: Lang, rebind = false): Promise<Reply<{ deviceId: string }>> {
    const revokedBefore = rebind ? this.engine.parentDeviceIds() : []
    const r = guard(() => this.engine.parentSignIn(sub, label, lang, rebind))
    for (const id of revokedBefore) if (this.engine.device(id)?.revoked_at) this.closeDevice(id)
    await this.afterWrite()
    return r
  }

  async pair(code: string, label: string, lang: Lang): Promise<Reply<{ deviceId: string }>> {
    const r = guard(() => this.engine.pair(code, label, lang))
    await this.afterWrite()
    return r
  }

  async signOut(deviceId: string): Promise<void> {
    const a = this.actor(deviceId)
    if (!a) return
    this.engine.execute(a.actor, `signout-${deviceId}-${Date.now()}`, { type: 'revokeDevice', deviceId })
    this.closeDevice(deviceId)
    await this.afterWrite()
  }

  // ── Reads ─────────────────────────────────────────────────────────────────

  async state(deviceId: string): Promise<Reply<StateView>> {
    const a = this.actor(deviceId)
    if (!a) return { error: { code: 'signedOut' }, status: 401 }
    return guard(() => this.engine.state(a.actor))
  }

  private read<T>(deviceId: string, fn: (actor: Actor) => T): Reply<T> {
    const a = this.actor(deviceId)
    if (!a) return { error: { code: 'signedOut' }, status: 401 }
    if (a.pending) return { error: { code: 'pendingDevice' }, status: 403 }
    return guard(() => fn(a.actor))
  }

  async ledger(deviceId: string, childId: string, before: number | null): Promise<Reply<LedgerPage>> {
    return this.read(deviceId, (a) => this.engine.ledger(a, childId, before))
  }

  async history(deviceId: string, childId: string): Promise<Reply<ResultView[]>> {
    return this.read(deviceId, (a) => this.engine.history(a, childId))
  }

  async taskDetail(deviceId: string, taskId: string): Promise<Reply<TaskDetail>> {
    return this.read(deviceId, (a) => this.engine.taskDetail(a, taskId))
  }

  async stats(deviceId: string, childId: string, from: string | null, to: string | null): Promise<Reply<StatsResponse>> {
    return this.read(deviceId, (a) => {
      const today = this.engine.today()
      const end = to ?? today
      const start = from ?? new Date(Date.parse(`${end}T12:00:00Z`) - 13 * 86400_000).toISOString().slice(0, 10)
      return this.engine.stats(a, childId, start, end)
    })
  }

  async exportData(deviceId: string): Promise<Reply<unknown>> {
    return this.read(deviceId, (a) => {
      if (a.role !== 'parent') throw new DomainError('forbidden')
      return this.engine.exportData()
    })
  }

  async verifyLedger(deviceId: string): Promise<Reply<unknown>> {
    return this.read(deviceId, (a) => {
      if (a.role !== 'parent') throw new DomainError('forbidden')
      return this.engine.verifyLedger()
    })
  }

  // ── Writes ────────────────────────────────────────────────────────────────

  async command(deviceId: string, key: string, cmd: Command): Promise<Reply<CommandResult>> {
    const a = this.actor(deviceId)
    if (!a) return { error: { code: 'signedOut' }, status: 401 }
    if (a.pending) return { error: { code: 'pendingDevice' }, status: 403 }
    const r = guard(() => this.engine.execute(a.actor, key, cmd))
    if ('ok' in r && 'ok' in r.ok && r.ok.ok && typeof r.ok.ok.revoked === 'string') this.closeDevice(r.ok.ok.revoked)
    await this.afterWrite()
    return r
  }

  /** Restores an export into an empty family (recovery into a new installation). */
  async importData(deviceId: string, data: unknown): Promise<Reply<null>> {
    const a = this.actor(deviceId)
    if (!a || a.pending) return { error: { code: 'signedOut' }, status: 401 }
    if (a.actor.role !== 'parent') return { error: { code: 'forbidden' }, status: 403 }
    const r = guard(() => {
      this.engine.importData(data as Parameters<Engine['importData']>[0])
      return null
    })
    await this.afterWrite()
    return r
  }

  async ack(deviceId: string, body: { deliveryId?: string; taskId?: string; attempt?: number; kind?: 'received' | 'opened' }): Promise<Reply<boolean>> {
    const a = this.actor(deviceId)
    if (!a || a.pending) return { error: { code: 'signedOut' }, status: 401 }
    const r = guard(() => this.engine.ack(a.actor, body))
    if ('ok' in r && r.ok) await this.afterWrite()
    return r
  }

  async setPush(deviceId: string, sub: unknown): Promise<Reply<null>> {
    const a = this.actor(deviceId)
    if (!a || a.pending) return { error: { code: 'signedOut' }, status: 401 }
    const r = guard(() => {
      this.engine.setSubscription(a.actor, sub)
      return null
    })
    await this.afterWrite()
    return r
  }

  // ── Live updates ──────────────────────────────────────────────────────────

  /** WebSocket upgrade; the Worker has already checked the session and the origin. */
  async fetch(req: Request): Promise<Response> {
    const deviceId = req.headers.get('X-Device-Id') ?? ''
    const a = this.actor(deviceId)
    if (!a || req.headers.get('Upgrade') !== 'websocket') return new Response('forbidden', { status: 403 })
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1], [deviceId])
    pair[1].send(JSON.stringify({ type: 'version', version: this.engine.version() }))
    // A child device coming online may now be reachable.
    this.broadcast()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): Promise<void> {
    // Only "ping" is expected (answered automatically). Anything else: ignore,
    // but drop sockets of devices that lost access.
    const [deviceId] = this.ctx.getTags(ws)
    if (!deviceId || !this.actor(deviceId)) ws.close(4001, 'revoked')
    void msg
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye')
    } catch {
      // already closed
    }
    this.broadcast()
  }
}
