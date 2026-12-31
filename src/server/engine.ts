// The family engine: the only code that changes a family's data. It runs in
// the family Durable Object over its SQLite storage, and in the tests over
// node:sqlite with a controlled clock. Every change is a command checked for
// identity, role, state and version inside one transaction; time-driven work
// (scheduled starts, reminders, deadlines, period resets) is a durable job.
// Notifications are queued as deliveries in the same transaction and sent
// after it commits, so a failed send never undoes or repeats a decision.

import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { isValidZone, localDate, localTime, nextBoundary, parseDate, resolveLocal, zonedParts, type ResetMode } from '../domain/calendar'
import { activeMs, pointsFor, proposal, RULE_VERSION, type Decision, type Segment } from '../domain/scoring'
import { computeStats, type ResultRow } from '../domain/stats'
import { pushText, type PushKind } from '../lib/i18n/messages'
import type {
  ChildState,
  ChildSummary,
  Command,
  CommandResult,
  DeclarationView,
  DeviceView,
  Lang,
  LedgerPage,
  LedgerRow,
  NoticeView,
  ParentState,
  Policy,
  PushSubscriptionJSON,
  ResultView,
  Role,
  RoutineView,
  TemplateView,
  ScheduleView,
  Settings,
  StateView,
  StatsResponse,
  StepParams,
  TaskDetail,
  TaskView,
} from '../lib/protocol'
import { NOTES, ROUTINES, SHELF_GROUPS, TASKS, taskIcon } from '../lib/catalogue'
import { GUARDIANS, isGuardian, type GuardianId } from '../lib/guardians'
import { appRoutine, FIRST_ROUTINES, FIRST_TASKS, isChanged, stepOf } from '../lib/starters'
import { TERMS_CHANGE, type TermsChange } from '../lib/terms'
import { DomainError, one, type Db, type SqlValue } from './db'
import { EMPTY_SHELF } from '../lib/shelf'
import { migrate } from './schema'
import { convertTexts, markAppRoutines, deviceKind } from './texts'

// ── Constants ───────────────────────────────────────────────────────────────

const OPEN = "('running', 'paused', 'awaiting')"
/** Optional reminders before the deadline (NOTIFICATIONS.md). */
export const WARN_THRESHOLDS = [120_000, 30_000] as const
/** The "no confirmation" alert fires after the smaller of 30 s and half the duration. */
const NOACK_MAX_MS = 30_000
/** A tap received within this window of the tap itself counts as confirmed. */
export const CONFIRM_WINDOW_MS = 5_000
/** What one family may keep in use at a time; far above what a home needs. */
/** One child for each guardian. */
export const LIMITS = { children: 8, templates: 300, routines: 100, schedules: 200 }
/** For a family that registered by itself: actions in a day, and rows of a restored copy. */
export const HOSTED_DAILY = 600
export const HOSTED_IMPORT_ROWS = 20_000
export const INVITE_MS = 5 * 60_000
const PAIR_FAIL_WINDOW_MS = 15 * 60_000
const PAIR_FAIL_MAX = 10
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 8
const SEEN_EVERY_MS = 5 * 60_000
const BACKOFF_MS = [5_000, 30_000, 120_000, 600_000]
/** Push time-to-live in seconds: short for reminders, longer for decisions. */
const TTL: Record<PushKind, number> = {
  start: 900,
  warn120: 120,
  warn30: 30,
  timeUpChild: 1800,
  checkTaskParent: 3600,
  declared: 43200,
  result: 43200,
  durationChanged: 600,
  cancelled: 600,
  restarted: 900,
  returned: 900,
  noConfirm: 600,
  deliveryImpossible: 3600,
  scheduleConflict: 43200,
  scheduleMissed: 43200,
  exchanged: 43200,
  test: 300,
}
const URGENT: PushKind[] = ['start', 'warn120', 'warn30', 'timeUpChild', 'restarted', 'returned', 'declared']

const MODES: ResetMode[] = ['permanent', 'manual', 'daily', 'weekly', 'monthly']

const DEFAULT_SETTINGS: Settings = {
  zone: 'Europe/Lisbon',
  warn120: true,
  warn30: true,
  policy: { mode: 'permanent', base: 0, weekStart: 1 },
  exchange: { enabled: true, minutesPerPoint: 5, days: [6, 7] },
  shelf: EMPTY_SHELF,
}

// ── Row types ───────────────────────────────────────────────────────────────

interface TaskRow {
  [k: string]: SqlValue
  id: string
  child_id: string
  origin: 'manual' | 'schedule' | 'routine'
  template_id: string | null
  schedule_id: string | null
  run_id: string | null
  step_index: number | null
  name: string
  icon: string
  initial_duration_ms: number
  duration_ms: number
  value: number
  state: TaskView['state']
  version: number
  attempt: number
  gen: number
  emitted: string
  created_at: number
  started_at: number | null
  frozen_ms: number | null
  frozen_at: number | null
  received_at: number | null
  opened_at: number | null
  noack_at: number | null
  deadline_at: number | null
  closed_at: number | null
  deleted_at: number | null
}

interface DeviceRow {
  [k: string]: SqlValue
  id: string
  role: Role
  child_id: string | null
  label: string
  lang: Lang
  created_at: number
  confirmed_at: number | null
  revoked_at: number | null
  last_seen_at: number | null
  alerts: number
  push_endpoint: string | null
  push_p256dh: string | null
  push_auth: string | null
  push_status: string
  sound_tested_at: number | null
}

interface EvalRow {
  [k: string]: SqlValue
  id: string
  task_id: string
  attempt: number
  revision: number
  active_ms: number
  duration_ms: number
  value: number
  proposal: number
  decision: Decision | 'void'
  points: number
  note: string
  time_basis: string | null
  completed_at: number
  at: number
  reason: string | null
}

interface PeriodRow {
  [k: string]: SqlValue
  id: string
  child_id: string
  start_at: number
  end_at: number | null
  mode: ResetMode
  base: number
  closed_at: number | null
}

interface ScheduleRow {
  [k: string]: SqlValue
  id: string
  child_id: string
  kind: 'task' | 'routine'
  payload: string
  local_date: string
  local_time: string
  zone: string
  due_at: number
  state: ScheduleView['state']
  task_id: string | null
}

interface JobRow {
  [k: string]: SqlValue
  key: string
  kind: 'warn' | 'deadline' | 'noack' | 'schedule' | 'boundary'
  due_at: number
  task_id: string | null
  attempt: number | null
  gen: number | null
  ref: string | null
}

interface DeliveryRow {
  [k: string]: SqlValue
  id: string
  event: string
  device_id: string
  kind: PushKind
  task_id: string | null
  attempt: number | null
  title: string
  body: string
  url: string
  tag: string
  ttl: number
  urgency: string
  status: string
  attempts: number
  next_at: number | null
  expires_at: number
}

export interface Actor {
  deviceId: string
  role: Role
  childId: string | null
}

export interface EngineDeps {
  now(): number
  id?(): string
  /** Whether a device has an open live connection right now. */
  online?(deviceId: string): boolean
  /** The announced change to the terms; the published one unless a test says otherwise. */
  termsChange?: TermsChange | null
}

export interface OutgoingPush {
  id: string
  deviceId: string
  subscription: PushSubscriptionJSON
  payload: { title: string; body: string; url: string; tag: string; deliveryId: string; kind: PushKind }
  ttl: number
  urgency: 'normal' | 'high'
  topic: string
}

/** What the transport says about one send: an HTTP status, or null for a network failure. */
export type PushOutcome = number | null

interface RoutinePayload {
  routineId: string | null
  name: string
  steps: StepParams[]
}

// ── Validation helpers ──────────────────────────────────────────────────────

/** Names are chosen from a list, by id or in either language; the id is what is kept. */
function listed(list: typeof TASKS, v: unknown): string {
  const id = list.id(v)
  if (!id) throw new DomainError('nameInvalid')
  return id
}

function noteText(v: unknown): string {
  if (v === undefined || v === null || v === '') return ''
  const id = NOTES.id(v)
  if (!id) throw new DomainError('noteInvalid')
  return id
}

function int(v: unknown, min: number, max: number, code: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new DomainError(code, { min, max })
  return v
}

export function checkStep(p: unknown): StepParams {
  if (!p || typeof p !== 'object') throw new DomainError('badRequest')
  const s = p as Partial<StepParams>
  return {
    name: listed(TASKS, s.name),
    durationMs: int(s.durationMs, 10_000, 24 * 3600_000, 'durationInvalid'),
    value: int(s.value, 1, 1000, 'valueInvalid'),
    templateId: typeof s.templateId === 'string' ? s.templateId : null,
  }
}

/** Columns `convertTexts` rewrites in a restored copy. */
const READ_TEXTS = new Set(['nickname', 'avatar', 'name', 'icon', 'label', 'note', 'reason', 'steps', 'payload', 'params'])

/** The settings of a restored copy: only the known fields, each one valid or as in a new family. */
function cleanSettings(v: unknown): Settings {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<Settings>
  const d = DEFAULT_SETTINGS
  const num = (x: unknown, min: number, max: number, or: number) => (typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max ? x : or)
  const flag = (x: unknown, or: boolean) => (typeof x === 'boolean' ? x : or)
  const refs = (x: unknown) => (Array.isArray(x) ? x.filter((r) => typeof r === 'string' && /^(task|routine):[\w-]{1,40}$/.test(r)) : [])
  const groups = Array.isArray(s.shelf?.groups) ? s.shelf.groups.filter((g) => typeof g?.id === 'string' && /^[\w-]{1,40}$/.test(g.id)) : []
  return {
    zone: typeof s.zone === 'string' && isValidZone(s.zone) ? s.zone : d.zone,
    warn120: flag(s.warn120, d.warn120),
    warn30: flag(s.warn30, d.warn30),
    policy: {
      mode: MODES.includes(s.policy?.mode as ResetMode) ? s.policy!.mode : d.policy.mode,
      base: num(s.policy?.base, -100_000, 100_000, d.policy.base),
      weekStart: num(s.policy?.weekStart, 1, 7, d.policy.weekStart),
    },
    exchange: {
      enabled: flag(s.exchange?.enabled, d.exchange.enabled),
      minutesPerPoint: num(s.exchange?.minutesPerPoint, 1, 240, d.exchange.minutesPerPoint),
      days: Array.isArray(s.exchange?.days) ? s.exchange.days.filter((x) => num(x, 1, 7, 0) > 0) : d.exchange.days,
    },
    // Group names go through `convertTexts` with the rest.
    shelf: { rev: num(s.shelf?.rev, 0, Number.MAX_SAFE_INTEGER, 0), loose: refs(s.shelf?.loose), groups: groups.slice(0, 50).map((g) => ({ id: g.id, name: g.name, items: refs(g.items) })) },
  }
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(',')}}`
  return JSON.stringify(v)
}

export function normaliseCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Push services the app may send to; anything else is refused. */
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^android\.googleapis\.com$/]

export function validSubscription(sub: unknown): PushSubscriptionJSON | null {
  if (!sub || typeof sub !== 'object') return null
  const s = sub as PushSubscriptionJSON
  if (typeof s.endpoint !== 'string' || s.endpoint.length > 1024) return null
  let u: URL
  try {
    u = new URL(s.endpoint)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || !PUSH_HOSTS.some((h) => h.test(u.hostname))) return null
  const { p256dh, auth } = s.keys ?? ({} as PushSubscriptionJSON['keys'])
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return null
  if (!/^[A-Za-z0-9_-]+=*$/.test(p256dh) || !/^[A-Za-z0-9_-]+=*$/.test(auth)) return null
  return { endpoint: s.endpoint, keys: { p256dh, auth } }
}

// ── Engine ──────────────────────────────────────────────────────────────────

export class Engine {
  constructor(
    private db: Db,
    private deps: EngineDeps,
  ) {}

  private now(): number {
    return this.deps.now()
  }

  private newId(): string {
    return this.deps.id ? this.deps.id() : randomUUID().replace(/-/g, '').slice(0, 20)
  }

  private online(deviceId: string): boolean {
    return this.deps.online ? this.deps.online(deviceId) : false
  }

  /** Creates or upgrades the schema and the default settings. */
  init(): void {
    migrate(this.db)
    this.db.tx(() => {
      if (this.meta('settings') === null) this.setMeta('settings', JSON.stringify(DEFAULT_SETTINGS))
      if (this.meta('version') === null) this.setMeta('version', '1')
    })
  }

  // ── Meta ──────────────────────────────────────────────────────────────────

  private meta(k: string): string | null {
    return one<{ v: string }>(this.db, 'SELECT v FROM meta WHERE k = ?', k)?.v ?? null
  }

  private setMeta(k: string, v: string): void {
    this.db.run('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v)
  }

  // ── Limits of a family that registered by itself ─────────────────────────

  setHosted(): void {
    if (!this.hosted()) this.setMeta('hosted', '1')
  }

  hosted(): boolean {
    return this.meta('hosted') === '1'
  }

  /** Every family shares the installation's daily allowance: one cannot use it up alone. */
  countCommand(): void {
    if (!this.hosted()) return
    const day = Math.floor(this.now() / 86_400_000)
    const [d, n] = (this.meta('used') ?? '').split(':').map(Number)
    const used = d === day ? n : 0
    if (used >= HOSTED_DAILY) throw new DomainError('dailyLimit')
    this.setMeta('used', `${day}:${used + 1}`)
  }

  private room(table: keyof typeof LIMITS, inUse: string): void {
    if (one<{ n: number }>(this.db, `SELECT COUNT(*) AS n FROM ${table} WHERE ${inUse}`)!.n >= LIMITS[table]) throw new DomainError('tooMany', { max: LIMITS[table] })
  }

  settings(): Settings {
    const s = JSON.parse(this.meta('settings') ?? 'null') as Settings | null
    return { ...DEFAULT_SETTINGS, ...(s ?? {}), policy: { ...DEFAULT_SETTINGS.policy, ...(s?.policy ?? {}) }, exchange: { ...DEFAULT_SETTINGS.exchange, ...(s?.exchange ?? {}) } }
  }

  version(): number {
    return Number(this.meta('version') ?? 1)
  }

  private bump(): number {
    const v = this.version() + 1
    this.setMeta('version', String(v))
    return v
  }

  // ── Devices and sessions ──────────────────────────────────────────────────

  device(id: string): DeviceRow | null {
    return one<DeviceRow>(this.db, 'SELECT * FROM devices WHERE id = ?', id)
  }

  parentDeviceIds(): string[] {
    return this.db.all<{ id: string }>("SELECT id FROM devices WHERE role = 'parent' AND revoked_at IS NULL").map((d) => d.id)
  }

  /**
   * The actor behind a session cookie's device id, or null when the device
   * no longer exists or was revoked. `pending` marks a child device the
   * parent has not confirmed yet: it may only read its own pairing status.
   */
  actorFor(deviceId: string): { actor: Actor; pending: boolean } | null {
    const d = this.device(deviceId)
    if (!d || d.revoked_at !== null) return null
    if (d.role === 'child') {
      const c = one(this.db, 'SELECT id FROM children WHERE id = ? AND archived_at IS NULL', d.child_id)
      if (!c) return null
    }
    const now = this.now()
    if (d.last_seen_at === null || now - d.last_seen_at > SEEN_EVERY_MS) this.db.run('UPDATE devices SET last_seen_at = ? WHERE id = ?', now, d.id)
    return { actor: { deviceId: d.id, role: d.role, childId: d.child_id }, pending: d.role === 'child' && d.confirmed_at === null }
  }

  /**
   * Signs the authorised parent in on a new device. The first sign-in binds
   * the family to the Google account's stable id; any other account is
   * refused afterwards, even with an allowed address (the Worker checks the
   * address list first).
   */
  /**
   * The first parent sign-in binds the Google account to the family; later
   * sign-ins must come from that account. `rebind` is the owner's recovery
   * path when that account is lost (set on the server only, never by a
   * client): the new account takes over and the old parent sessions end.
   */
  parentSignIn(sub: string, label: string, lang: Lang, rebind = false): { deviceId: string } {
    return this.db.tx(() => {
      const bound = this.meta('parent_sub')
      if (bound !== null && bound !== sub) {
        if (!rebind) throw new DomainError('notAuthorized')
        this.db.run("UPDATE devices SET revoked_at = ? WHERE role = 'parent' AND revoked_at IS NULL", this.now())
        this.setMeta('parent_sub', sub)
      }
      if (bound === null) this.setMeta('parent_sub', sub)
      const id = this.newId()
      this.db.run(
        "INSERT INTO devices (id, role, label, lang, created_at, confirmed_at, last_seen_at) VALUES (?, 'parent', ?, ?, ?, ?, ?)",
        id,
        deviceKind(label),
        lang,
        this.now(),
        this.now(),
        this.now(),
      )
      this.bump()
      return { deviceId: id }
    })
  }

  /** The child's installed app enters (or scans) the parent's temporary code. */
  pair(code: string, label: string, lang: Lang): { deviceId: string } {
    const now = this.now()
    const failures = one<{ n: number }>(this.db, 'SELECT COUNT(*) AS n FROM pair_failures WHERE at > ?', now - PAIR_FAIL_WINDOW_MS)!.n
    if (failures >= PAIR_FAIL_MAX) throw new DomainError('tooManyAttempts')
    const hash = sha256(normaliseCode(code))
    const inv = one<{ id: string; child_id: string; expires_at: number; consumed_at: number | null; cancelled_at: number | null }>(
      this.db,
      'SELECT id, child_id, expires_at, consumed_at, cancelled_at FROM invites WHERE code_hash = ?',
      hash,
    )
    if (!inv || inv.consumed_at !== null || inv.cancelled_at !== null || inv.expires_at <= now) {
      this.db.tx(() => {
        this.db.run('INSERT INTO pair_failures (at) VALUES (?)', now)
        this.db.run('DELETE FROM pair_failures WHERE at <= ?', now - PAIR_FAIL_WINDOW_MS)
        // Too many wrong codes: every open invitation stops working.
        if (failures + 1 >= PAIR_FAIL_MAX) this.db.run('UPDATE invites SET cancelled_at = ? WHERE consumed_at IS NULL AND cancelled_at IS NULL', now)
      })
      throw new DomainError('codeInvalid')
    }
    return this.db.tx(() => {
      const id = this.newId()
      this.db.run(
        "INSERT INTO devices (id, role, child_id, label, lang, created_at, last_seen_at, invite_id) VALUES (?, 'child', ?, ?, ?, ?, ?, ?)",
        id,
        inv.child_id,
        deviceKind(label),
        lang,
        now,
        now,
        inv.id,
      )
      this.db.run('UPDATE invites SET consumed_at = ?, device_id = ? WHERE id = ? AND consumed_at IS NULL', now, id, inv.id)
      this.notice('devicePending', id, inv.child_id, null, { label: deviceKind(label) })
      this.bump()
      return { deviceId: id }
    })
  }

  // ── Commands ──────────────────────────────────────────────────────────────

  /**
   * Runs one command once. A repeated key with the same content returns the
   * stored result, even after the family moved on; the same key with other
   * content is refused.
   */
  execute(actor: Actor, key: string, cmd: Command): CommandResult {
    if (typeof key !== 'string' || key.length < 8 || key.length > 80) return { error: { code: 'badRequest' }, version: this.version() }
    const hash = sha256(`${actor.deviceId}|${stableJson(cmd)}`)
    const prior = one<{ hash: string; result: string; device_id: string }>(this.db, 'SELECT hash, result, device_id FROM commands WHERE key = ?', key)
    if (prior) {
      if (prior.hash !== hash || prior.device_id !== actor.deviceId) return { error: { code: 'keyReused' }, version: this.version() }
      return { ...(JSON.parse(prior.result) as CommandResult), version: this.version() }
    }
    try {
      return this.db.tx(() => {
        this.catchUp(this.now())
        const ok = this.handle(actor, cmd)
        const version = this.bump()
        const stored = ok && 'code' in ok ? { ...ok, code: null } : ok
        this.db.run(
          'INSERT INTO commands (key, device_id, hash, result, at) VALUES (?, ?, ?, ?, ?)',
          key,
          actor.deviceId,
          hash,
          JSON.stringify({ ok: stored, version }),
          this.now(),
        )
        return { ok, version }
      })
    } catch (e) {
      if (!(e instanceof DomainError)) throw e
      const result: CommandResult = { error: { code: e.code, params: e.params }, version: this.version() }
      this.db.tx(() => {
        this.db.run(
          'INSERT INTO commands (key, device_id, hash, result, at) VALUES (?, ?, ?, ?, ?)',
          key,
          actor.deviceId,
          hash,
          JSON.stringify(result),
          this.now(),
        )
      })
      return result
    }
  }

  private handle(actor: Actor, cmd: Command): Record<string, unknown> | null {
    if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') throw new DomainError('badRequest')
    switch (cmd.type) {
      case 'setLang':
        if (cmd.lang !== 'pt-PT' && cmd.lang !== 'en-US') throw new DomainError('badRequest')
        this.db.run('UPDATE devices SET lang = ? WHERE id = ?', cmd.lang, actor.deviceId)
        return null
      case 'testPush': {
        const n = this.pushToDevice(actor.deviceId, 'test', `test:${actor.deviceId}:${this.now()}`, {})
        if (n === 0) throw new DomainError('noSubscription')
        return { queued: n }
      }
      case 'soundTested':
        this.db.run('UPDATE devices SET sound_tested_at = ? WHERE id = ?', this.now(), actor.deviceId)
        return null
    }
    if (actor.role === 'child') {
      if (cmd.type === 'declare') return this.declare(actor, cmd)
      if (cmd.type === 'exchange') return this.exchange(actor, cmd)
      throw new DomainError('forbidden')
    }
    switch (cmd.type) {
      case 'createChild':
        return this.createChild(cmd)
      case 'updateChild': {
        const c = this.child(cmd.childId)
        this.db.run('UPDATE children SET nickname = ? WHERE id = ?', this.freeGuardian(cmd.guardian, c.id), c.id)
        return null
      }
      case 'eraseChild':
        return this.eraseChild(cmd.childId)
      case 'seenTerms': {
        const change = this.termsChange()
        if (!change || change.version !== cmd.version) throw new DomainError('notFound')
        this.acceptTerms(change.version)
        return null
      }
      case 'setSettings':
        return this.setSettings(cmd)
      case 'setPolicy':
        return this.setPolicy(cmd)
      case 'setExchange':
        return this.setExchange(cmd)
      case 'voidExchange':
        return this.voidExchange(cmd)
      case 'useTemplate':
        return this.useTemplate(cmd.name)
      case 'useRoutine':
        return this.useRoutine(cmd)
      case 'resetRoutine':
        return this.resetRoutine(cmd.id)
      case 'deleteRoutine':
        return this.deleteRoutine(cmd.id)
      case 'setShelf':
        return this.setShelf(cmd)
      case 'resetNow':
        return this.resetNow(cmd.childId)
      case 'saveTemplate':
        return this.saveTemplate(cmd)
      case 'archiveTemplate':
        this.db.run('UPDATE templates SET archived_at = ? WHERE id = ? AND archived_at IS NULL', this.now(), String(cmd.id))
        return null
      case 'saveRoutine':
        return this.saveRoutine(cmd)
      case 'archiveRoutine':
        this.db.run('UPDATE routines SET archived_at = ? WHERE id = ? AND archived_at IS NULL', this.now(), String(cmd.id))
        return null
      case 'startTask':
        return this.startTask(cmd)
      case 'startRoutine':
        return this.startRoutine(cmd.childId, cmd.routineId)
      case 'startReady': {
        const t = this.task(cmd.taskId)
        if (t.state !== 'ready') throw new DomainError('wrongState', { state: t.state })
        this.startTaskRow(t.id, this.now())
        return { taskId: t.id }
      }
      case 'endRoutine':
        return this.endRoutine(cmd.runId)
      case 'schedule':
        return this.schedule(cmd)
      case 'reschedule':
        return this.reschedule(cmd)
      case 'cancelSchedule': {
        const s = this.scheduleRow(cmd.scheduleId)
        if (!['pending', 'conflict', 'missed'].includes(s.state)) throw new DomainError('wrongState', { state: s.state })
        this.db.run("UPDATE schedules SET state = 'cancelled', closed_at = ? WHERE id = ?", this.now(), s.id)
        this.db.run("UPDATE jobs SET state = 'stale' WHERE kind = 'schedule' AND ref = ? AND state = 'pending'", s.id)
        this.dismissNoticesFor(s.id)
        return null
      }
      case 'startScheduleNow':
        return this.startScheduleNow(cmd.scheduleId)
      case 'pause':
        return this.pause(cmd.taskId, cmd.version)
      case 'resume':
        return this.resume(cmd.taskId, cmd.version)
      case 'changeDuration':
        return this.changeDuration(cmd.taskId, cmd.version, cmd.durationMs)
      case 'restart':
        return this.restart(cmd.taskId, cmd.version)
      case 'cancel':
        return this.cancel(cmd.taskId, cmd.version)
      case 'returnTask':
        return this.returnTask(cmd.taskId, cmd.version)
      case 'evaluate':
        return this.evaluate(actor, cmd)
      case 'reviseEvaluation':
        this.entryOf(cmd.childId, this.task(cmd.taskId).child_id)
        return this.revise(actor, cmd.taskId, cmd.decision, cmd.note, cmd.reason, cmd.version)
      case 'editNote':
        this.entryOf(cmd.childId, this.task(cmd.taskId).child_id)
        return this.editNote(cmd.taskId, cmd.note, cmd.version)
      case 'voidEvaluation':
        this.entryOf(cmd.childId, this.task(cmd.taskId).child_id)
        return this.voidEvaluation(actor, cmd.taskId, cmd.reason, cmd.version)
      case 'adjust':
        return this.adjust(actor, cmd.childId, cmd.delta, cmd.note)
      case 'editAdjustment':
        this.entryOf(cmd.childId, this.adjustment(cmd.adjustmentId).child_id)
        return this.editAdjustment(actor, cmd.adjustmentId, cmd.delta, cmd.note, cmd.revision)
      case 'voidAdjustment':
        this.entryOf(cmd.childId, this.adjustment(cmd.adjustmentId).child_id)
        return this.voidAdjustment(actor, cmd.adjustmentId, cmd.revision)
      case 'createInvite':
        return this.createInvite(cmd.childId)
      case 'cancelInvite':
        this.db.run('UPDATE invites SET cancelled_at = ? WHERE id = ? AND consumed_at IS NULL AND cancelled_at IS NULL', this.now(), String(cmd.inviteId))
        return null
      case 'confirmDevice': {
        const d = this.device(cmd.deviceId)
        if (!d || d.role !== 'child' || d.revoked_at !== null) throw new DomainError('notFound')
        if (d.confirmed_at === null) this.db.run('UPDATE devices SET confirmed_at = ? WHERE id = ?', this.now(), d.id)
        this.dismissNoticesFor(d.id)
        return null
      }
      case 'revokeDevice': {
        const d = this.device(cmd.deviceId)
        if (!d) throw new DomainError('notFound')
        if (d.revoked_at === null) {
          this.db.run(
            "UPDATE devices SET revoked_at = ?, push_endpoint = NULL, push_p256dh = NULL, push_auth = NULL, push_status = 'off' WHERE id = ?",
            this.now(),
            d.id,
          )
          this.db.run("UPDATE deliveries SET status = 'skipped', error = 'revoked' WHERE device_id = ? AND status = 'queued'", d.id)
        }
        this.dismissNoticesFor(d.id)
        return { revoked: d.id }
      }
      case 'setDeviceAlerts': {
        const d = this.device(cmd.deviceId)
        if (!d || d.revoked_at !== null) throw new DomainError('notFound')
        this.db.run('UPDATE devices SET alerts = ? WHERE id = ?', cmd.alerts ? 1 : 0, d.id)
        // Switching off also drops what was waiting for this device (retries included).
        if (!cmd.alerts) this.db.run("UPDATE deliveries SET status = 'skipped' WHERE device_id = ? AND status = 'queued' AND kind <> 'test'", d.id)
        return null
      }
      case 'dismissNotice':
        this.db.run('UPDATE notices SET dismissed_at = ? WHERE id = ? AND dismissed_at IS NULL', this.now(), String(cmd.noticeId))
        return null
      case 'declare':
      case 'exchange':
        throw new DomainError('forbidden')
    }
    throw new DomainError('badRequest')
  }

  // ── Children, settings, periods ───────────────────────────────────────────

  private child(id: string): { id: string } {
    const c = one<{ id: string }>(this.db, 'SELECT id FROM children WHERE id = ? AND archived_at IS NULL', String(id))
    if (!c) throw new DomainError('notFound')
    return c
  }

  /** The guardian a child goes by; two children of a family never share one. */
  private freeGuardian(v: unknown, childId: string | null): GuardianId {
    if (!isGuardian(v)) throw new DomainError('nameInvalid')
    if (one(this.db, 'SELECT id FROM children WHERE nickname = ? AND archived_at IS NULL AND id IS NOT ?', v, childId)) throw new DomainError('guardianTaken')
    return v
  }

  private createChild(cmd: Extract<Command, { type: 'createChild' }>): Record<string, unknown> {
    const guardian = this.freeGuardian(cmd.guardian, null)
    const opening = int(cmd.opening ?? 0, -100_000, 100_000, 'valueInvalid')
    this.room('children', 'archived_at IS NULL')
    // A new family starts with something to use; one that already made its own library does not.
    const count = (table: string) => one<{ n: number }>(this.db, `SELECT COUNT(*) AS n FROM ${table}`)!.n
    if (count('children') + count('templates') + count('routines') === 0) this.addStarters()
    const id = this.newId()
    const now = this.now()
    this.db.run('INSERT INTO children (id, nickname, avatar, created_at) VALUES (?, ?, ?, ?)', id, guardian, '', now)
    this.openPeriod(id, now)
    const adj = this.newId()
    this.db.run("INSERT INTO adjustments (id, child_id, kind, delta, revision, author, at) VALUES (?, ?, 'opening', ?, 1, 'parent', ?)", adj, id, opening, now)
    this.append(id, { kind: 'opening', origin: `adj:${adj}`, rev: 1, delta: opening, label: 'opening', note: '' })
    return { childId: id }
  }

  /** Every device that ever belonged to a child, to close what it has open. */
  childDeviceIds(childId: string): string[] {
    return this.db.all<{ id: string }>('SELECT id FROM devices WHERE child_id = ?', String(childId)).map((d) => d.id)
  }

  /**
   * Erases one child for good, whatever is running: profile, tasks, taps,
   * reviews, points, exchanges, schedules, alerts and devices. The library and
   * the other children stay as they are.
   */
  private eraseChild(childId: string): null {
    const { id } = this.child(childId)
    const TASKS = 'SELECT id FROM tasks WHERE child_id = ?'
    // Alerts and stored answers have no column for the child: they are told by the ids they carry.
    const ids = new Set([id])
    for (const table of ['devices', 'invites', 'runs', 'schedules', 'tasks', 'adjustments', 'periods', 'exchanges'])
      for (const r of this.db.all<{ id: string }>(`SELECT id FROM ${table} WHERE child_id = ?`, id)) ids.add(r.id)
    const about = (text: string) => text.split(/[^\w-]+/).some((part) => ids.has(part))
    for (const d of this.db.all<{ id: string; event: string; device_id: string; task_id: string | null }>('SELECT id, event, device_id, task_id FROM deliveries'))
      if (ids.has(d.device_id) || (d.task_id !== null && ids.has(d.task_id)) || about(d.event)) this.db.run('DELETE FROM deliveries WHERE id = ?', d.id)
    // The parent's keys stay, so a repeated request is never carried out twice; what they answered goes.
    for (const c of this.db.all<{ key: string; device_id: string; result: string }>('SELECT key, device_id, result FROM commands'))
      if (ids.has(c.device_id)) this.db.run('DELETE FROM commands WHERE key = ?', c.key)
      else if (about(c.result)) this.db.run('UPDATE commands SET result = ? WHERE key = ?', JSON.stringify({ ok: null, version: 0 }), c.key)
    this.db.run(`DELETE FROM jobs WHERE task_id IN (${TASKS}) OR ref IN (SELECT id FROM schedules WHERE child_id = ?) OR ref IN (SELECT id FROM periods WHERE child_id = ?)`, id, id, id)
    this.db.run(`DELETE FROM notices WHERE child_id = ? OR task_id IN (${TASKS})`, id, id)
    for (const table of ['segments', 'declarations', 'evaluations']) this.db.run(`DELETE FROM ${table} WHERE task_id IN (${TASKS})`, id)
    for (const table of ['movements', 'periods', 'adjustments', 'exchanges', 'tasks', 'runs', 'schedules', 'invites', 'devices']) this.db.run(`DELETE FROM ${table} WHERE child_id = ?`, id)
    this.db.run('DELETE FROM children WHERE id = ?', id)
    return null
  }

  // ── Terms and privacy policy ──────────────────────────────────────────────

  private termsChange(): TermsChange | null {
    return this.deps.termsChange === undefined ? TERMS_CHANGE : this.deps.termsChange
  }

  /** The version of the terms this family's parent accepted or read. */
  acceptTerms(version: string): void {
    this.setMeta('terms', version)
  }

  /** What the parent has still to read, from the day it is announced and until they do. */
  private termsToRead(lang: Lang): ParentState['terms'] {
    const change = this.termsChange()
    return change && (this.meta('terms') ?? '') < change.version ? { version: change.version, text: change.text[lang] } : null
  }

  private setSettings(cmd: Extract<Command, { type: 'setSettings' }>): null {
    const s = this.settings()
    if (cmd.zone !== undefined) {
      if (typeof cmd.zone !== 'string' || !isValidZone(cmd.zone)) throw new DomainError('zoneInvalid')
      s.zone = cmd.zone
    }
    if (cmd.warn120 !== undefined) s.warn120 = !!cmd.warn120
    if (cmd.warn30 !== undefined) s.warn30 = !!cmd.warn30
    this.setMeta('settings', JSON.stringify(s))
    for (const t of this.db.all<TaskRow>("SELECT * FROM tasks WHERE state = 'running'")) this.planTimers(t.id)
    if (cmd.zone !== undefined) this.replanBoundaries()
    return null
  }

  private setPolicy(cmd: Extract<Command, { type: 'setPolicy' }>): null {
    if (!MODES.includes(cmd.mode)) throw new DomainError('badRequest')
    const policy: Policy = {
      mode: cmd.mode,
      base: int(cmd.base, -100_000, 100_000, 'valueInvalid'),
      weekStart: cmd.weekStart === undefined ? 1 : int(cmd.weekStart, 1, 7, 'badRequest'),
    }
    const s = this.settings()
    s.policy = policy
    this.setMeta('settings', JSON.stringify(s))
    // Only future boundaries change: the open period now ends at the new mode's next boundary.
    this.replanBoundaries()
    return null
  }

  private replanBoundaries(): void {
    const s = this.settings()
    const now = this.now()
    for (const p of this.db.all<PeriodRow>('SELECT * FROM periods WHERE closed_at IS NULL')) {
      const end = nextBoundary(s.policy.mode, now, s.zone, s.policy.weekStart)
      this.db.run('UPDATE periods SET end_at = ?, mode = ?, base = ? WHERE id = ?', end, s.policy.mode, s.policy.base, p.id)
      this.db.run("UPDATE jobs SET state = 'stale' WHERE kind = 'boundary' AND ref = ? AND state = 'pending'", p.id)
      if (end !== null) this.job(`boundary:${p.id}:${end}`, 'boundary', end, { ref: p.id })
    }
  }

  private openPeriod(childId: string, start: number): PeriodRow {
    const s = this.settings()
    const id = this.newId()
    const end = nextBoundary(s.policy.mode, start, s.zone, s.policy.weekStart)
    this.db.run('INSERT INTO periods (id, child_id, start_at, end_at, mode, base) VALUES (?, ?, ?, ?, ?, ?)', id, childId, start, end, s.policy.mode, s.policy.base)
    if (end !== null) this.job(`boundary:${id}:${end}`, 'boundary', end, { ref: id })
    return one<PeriodRow>(this.db, 'SELECT * FROM periods WHERE id = ?', id)!
  }

  private currentPeriod(childId: string): PeriodRow {
    const p = one<PeriodRow>(this.db, 'SELECT * FROM periods WHERE child_id = ? AND closed_at IS NULL ORDER BY start_at DESC LIMIT 1', childId)
    return p ?? this.openPeriod(childId, this.now())
  }

  /** Closes a period at `at`, opens the next one and records the reset to the base. */
  private rollPeriod(childId: string, p: PeriodRow, at: number): void {
    this.db.run('UPDATE periods SET end_at = ?, closed_at = ? WHERE id = ?', at, this.now(), p.id)
    const s = this.settings()
    const next = this.openPeriod(childId, at)
    const delta = s.policy.base - this.balance(childId)
    this.append(childId, { kind: 'reset', origin: `reset:${next.id}`, rev: 1, delta, label: 'reset', note: '', at, periodId: next.id })
  }

  /** Applies every period boundary already due, once each, oldest first. */
  private catchUp(now: number): boolean {
    let changed = false
    for (const c of this.db.all<{ id: string }>('SELECT id FROM children WHERE archived_at IS NULL')) {
      for (let guard = 0; guard < 1000; guard++) {
        const p = this.currentPeriod(c.id)
        if (p.end_at === null || p.end_at > now) break
        this.rollPeriod(c.id, p, p.end_at)
        changed = true
      }
    }
    return changed
  }

  private resetNow(childId: string): null {
    this.child(childId)
    if (this.settings().policy.mode !== 'manual') throw new DomainError('notManualMode')
    this.rollPeriod(childId, this.currentPeriod(childId), this.now())
    return null
  }

  // ── Ledger ────────────────────────────────────────────────────────────────

  balance(childId: string): number {
    return one<{ b: number }>(this.db, 'SELECT balance_after AS b FROM movements WHERE child_id = ? ORDER BY seq DESC LIMIT 1', childId)?.b ?? 0
  }

  private append(
    childId: string,
    m: { kind: LedgerRow['kind']; origin: string; rev: number; delta: number; label: string; note: string; at?: number; periodId?: string; author?: Role },
  ): void {
    const last = one<{ seq: number; b: number }>(this.db, 'SELECT seq, balance_after AS b FROM movements WHERE child_id = ? ORDER BY seq DESC LIMIT 1', childId)
    const seq = (last?.seq ?? 0) + 1
    const balance = (last?.b ?? 0) + m.delta
    this.db.run(
      'INSERT INTO movements (child_id, seq, at, kind, origin, rev, delta, balance_after, period_id, label, note, author) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      childId,
      seq,
      m.at ?? this.now(),
      m.kind,
      m.origin,
      m.rev,
      m.delta,
      balance,
      m.periodId ?? this.currentPeriod(childId).id,
      m.label,
      m.note,
      m.author ?? 'parent',
    )
  }

  /** Net effect still in force of one entry (a task or an adjustment). */
  private net(origin: string): number {
    return one<{ n: number }>(this.db, 'SELECT COALESCE(SUM(delta), 0) AS n FROM movements WHERE origin = ?', origin)!.n
  }

  /**
   * Applies a change to an entry. Inside the open period it moves the balance;
   * for an entry of a closed period it shows the correction there with its
   * closing compensation, so today's balance and base stay unchanged.
   */
  private correct(childId: string, origin: string, rev: number, kind: 'correction' | 'void', delta: number, label: string, note: string): void {
    const first = one<{ period_id: string }>(this.db, 'SELECT period_id FROM movements WHERE origin = ? ORDER BY seq LIMIT 1', origin)
    const period = first ? one<PeriodRow>(this.db, 'SELECT * FROM periods WHERE id = ?', first.period_id) : null
    if (period && period.closed_at !== null) {
      this.append(childId, { kind, origin, rev, delta, label, note, periodId: period.id })
      this.append(childId, { kind: 'compensation', origin: `close:${origin}`, rev, delta: -delta, label, note: '', periodId: period.id })
    } else {
      this.append(childId, { kind, origin, rev, delta, label, note })
    }
  }

  private adjust(_actor: Actor, childId: string, delta: number, note: string): Record<string, unknown> {
    this.child(childId)
    const d = int(delta, -100_000, 100_000, 'valueInvalid')
    if (d === 0) throw new DomainError('valueInvalid')
    const n = noteText(note)
    const id = this.newId()
    this.db.run("INSERT INTO adjustments (id, child_id, kind, delta, note, revision, author, at) VALUES (?, ?, 'manual', ?, ?, 1, 'parent', ?)", id, childId, d, n, this.now())
    this.append(childId, { kind: 'manual', origin: `adj:${id}`, rev: 1, delta: d, label: 'manual', note: n })
    return { adjustmentId: id, balance: this.balance(childId) }
  }

  private adjustment(id: string) {
    const a = one<{ id: string; child_id: string; kind: string; delta: number; note: string; revision: number; voided_at: number | null }>(
      this.db,
      'SELECT * FROM adjustments WHERE id = ?',
      String(id),
    )
    if (!a) throw new DomainError('notFound')
    if (a.voided_at !== null) throw new DomainError('alreadyVoided')
    return a
  }

  /**
   * A correction states the revision the parent was looking at. If the entry
   * changed since (another session, another device), nothing is applied and the
   * current values come back, so an old form can never undo a newer change.
   */
  /** A correction names the profile on the parent's screen; an entry of another child is refused. */
  private entryOf(expected: unknown, actual: string): void {
    if (typeof expected !== 'string' || !expected) throw new DomainError('badRequest')
    if (expected !== actual) throw new DomainError('wrongChild')
  }

  private expectRevision(actual: number, expected: unknown, current: Record<string, unknown>): void {
    if (typeof expected !== 'number' || !Number.isInteger(expected)) throw new DomainError('badRequest')
    if (expected !== actual) throw new DomainError('entryChanged', { revision: actual, ...current })
  }

  private editAdjustment(_actor: Actor, id: string, delta: number, note: string, revision: number): Record<string, unknown> {
    const a = this.adjustment(id)
    if (a.voided_at !== null) throw new DomainError('alreadyVoided')
    this.expectRevision(a.revision, revision, { value: a.delta, note: a.note })
    const d = int(delta, -100_000, 100_000, 'valueInvalid')
    const n = noteText(note)
    if (d === a.delta && n === a.note) throw new DomainError('noChange')
    const rev = a.revision + 1
    this.db.run('UPDATE adjustments SET delta = ?, note = ?, revision = ? WHERE id = ?', d, n, rev, a.id)
    const origin = `adj:${a.id}`
    const diff = d - this.net(origin)
    if (diff !== 0) this.correct(a.child_id, origin, rev, 'correction', diff, a.kind, n)
    return { balance: this.balance(a.child_id) }
  }

  private voidAdjustment(_actor: Actor, id: string, revision: number): Record<string, unknown> {
    const a = this.adjustment(id)
    if (a.voided_at !== null) throw new DomainError('alreadyVoided')
    this.expectRevision(a.revision, revision, { value: a.delta, note: a.note })
    const rev = a.revision + 1
    this.db.run('UPDATE adjustments SET voided_at = ?, revision = ? WHERE id = ?', this.now(), rev, a.id)
    const origin = `adj:${a.id}`
    this.correct(a.child_id, origin, rev, 'void', -this.net(origin), a.kind, '')
    return { balance: this.balance(a.child_id) }
  }

  // ── Exchanging points for time ────────────────────────────────────────────

  private setExchange(cmd: Extract<Command, { type: 'setExchange' }>): null {
    if (typeof cmd.enabled !== 'boolean' || !Array.isArray(cmd.days)) throw new DomainError('badRequest')
    const days = [...new Set(cmd.days.map((d) => int(d, 1, 7, 'badRequest')))].sort((a, b) => a - b)
    if (cmd.enabled && days.length === 0) throw new DomainError('daysRequired')
    const s = this.settings()
    s.exchange = { enabled: cmd.enabled, minutesPerPoint: int(cmd.minutesPerPoint, 1, 240, 'minutesInvalid'), days }
    this.setMeta('settings', JSON.stringify(s))
    return null
  }

  /** The one movement a child decides: within the parent's rules, and never below zero. */
  private exchange(actor: Actor, cmd: Extract<Command, { type: 'exchange' }>): Record<string, unknown> {
    const childId = this.child(actor.childId!).id
    const { exchange: rules, zone } = this.settings()
    if (!rules.enabled) throw new DomainError('exchangeOff')
    if (!rules.days.includes(zonedParts(this.now(), zone).weekday)) throw new DomainError('exchangeDay')
    if (cmd.minutesPerPoint !== rules.minutesPerPoint) throw new DomainError('exchangeChanged')
    const points = int(cmd.points, 1, 100_000, 'valueInvalid')
    if (points > this.balance(childId)) throw new DomainError('notEnoughPoints')
    const id = this.newId()
    const minutes = points * rules.minutesPerPoint
    this.db.run('INSERT INTO exchanges (id, child_id, points, minutes, at) VALUES (?, ?, ?, ?, ?)', id, childId, points, minutes, this.now())
    this.append(childId, { kind: 'manual', origin: `exchange:${id}`, rev: 1, delta: -points, label: 'exchange', note: '', author: 'child' })
    this.notice('exchanged', id, childId, null, { points, minutes })
    this.pushTo('parent', null, 'exchanged', `exchange:${id}`, {})
    return { exchangeId: id, points, minutes, balance: this.balance(childId) }
  }

  /** The parent undoes an exchange: the points come back once. */
  private voidExchange(cmd: Extract<Command, { type: 'voidExchange' }>): Record<string, unknown> {
    const x = one<{ id: string; child_id: string; voided_at: number | null }>(this.db, 'SELECT * FROM exchanges WHERE id = ?', String(cmd.exchangeId))
    if (!x) throw new DomainError('notFound')
    this.entryOf(cmd.childId, x.child_id)
    if (x.voided_at !== null) throw new DomainError('alreadyVoided')
    this.db.run('UPDATE exchanges SET voided_at = ? WHERE id = ?', this.now(), x.id)
    const origin = `exchange:${x.id}`
    this.correct(x.child_id, origin, 2, 'void', -this.net(origin), 'exchange', '')
    this.dismissNoticesFor(x.id)
    return { balance: this.balance(x.child_id) }
  }

  // ── Library ───────────────────────────────────────────────────────────────

  /** What a new family starts with. */
  private addStarters(): void {
    for (const id of FIRST_TASKS) this.useTemplate(id)
    for (const id of FIRST_ROUTINES) this.useRoutine({ starter: id })
  }

  /** Puts a task in use: as the family last had it, or as in the catalogue. */
  private useTemplate(task: unknown): Record<string, unknown> {
    const name = listed(TASKS, task)
    const t = one<{ id: string; archived_at: number | null }>(this.db, 'SELECT id, archived_at FROM templates WHERE name = ? ORDER BY archived_at IS NOT NULL, archived_at DESC, created_at DESC LIMIT 1', name)
    if (!t) return this.saveTemplate({ type: 'saveTemplate', ...stepOf(name) })
    if (t.archived_at !== null) {
      this.room('templates', 'archived_at IS NULL')
      this.db.run('UPDATE templates SET archived_at = NULL WHERE id = ?', t.id)
    }
    return { templateId: t.id }
  }

  private useRoutine(cmd: { id?: string; starter?: string }): Record<string, unknown> {
    const steps = cmd.id ? null : appRoutine(cmd.starter)
    const r = cmd.id
      ? one<{ id: string; archived_at: number | null }>(this.db, 'SELECT id, archived_at FROM routines WHERE id = ?', String(cmd.id))
      : one<{ id: string; archived_at: number | null }>(this.db, 'SELECT id, archived_at FROM routines WHERE starter = ?', String(cmd.starter))
    if (!r) {
      if (!steps) throw new DomainError('notFound')
      const made = this.saveRoutine({ type: 'saveRoutine', name: cmd.starter!, steps })
      this.db.run('UPDATE routines SET starter = ? WHERE id = ?', cmd.starter!, String(made.routineId))
      return made
    }
    if (r.archived_at !== null) {
      this.room('routines', 'archived_at IS NULL')
      this.db.run('UPDATE routines SET archived_at = NULL WHERE id = ?', r.id)
    }
    return { routineId: r.id }
  }

  /** An app routine goes back to how the app made it, in use or not. */
  private resetRoutine(id: string): null {
    const r = one<{ id: string; starter: string | null }>(this.db, 'SELECT id, starter FROM routines WHERE id = ?', String(id))
    const steps = appRoutine(r?.starter)
    if (!r || !steps) throw new DomainError('notFound')
    this.db.run('UPDATE routines SET name = ?, steps = ?, version = version + 1, updated_at = ? WHERE id = ?', r.starter, JSON.stringify(steps), this.now(), r.id)
    return null
  }

  /** What was started or scheduled from it has its own copy and stays. */
  private deleteRoutine(id: string): null {
    const r = one<{ id: string; starter: string | null }>(this.db, 'SELECT id, starter FROM routines WHERE id = ?', String(id))
    if (!r) throw new DomainError('notFound')
    if (r.starter !== null) throw new DomainError('forbidden')
    this.db.run('DELETE FROM routines WHERE id = ?', r.id)
    return null
  }

  /** Order and groups of the library. Names of entries that do not exist, or come twice, are dropped. */
  private setShelf(cmd: Extract<Command, { type: 'setShelf' }>): null {
    const s = this.settings()
    if (cmd.rev !== s.shelf.rev) throw new DomainError('shelfChanged')
    if (!Array.isArray(cmd.loose) || !Array.isArray(cmd.groups) || cmd.groups.length > 50) throw new DomainError('badRequest')
    const ids = (table: string) => this.db.all<{ id: string }>(`SELECT id FROM ${table} WHERE archived_at IS NULL`).map((r) => r.id)
    const free = new Set([...ids('templates').map((id) => `task:${id}`), ...ids('routines').map((id) => `routine:${id}`)])
    const take = (refs: unknown): string[] => {
      if (!Array.isArray(refs)) throw new DomainError('badRequest')
      return refs.filter((r) => free.delete(r))
    }
    const loose = take(cmd.loose)
    const groups = cmd.groups.map((g) => {
      if (typeof g?.id !== 'string' || !/^[\w-]{1,40}$/.test(g.id)) throw new DomainError('badRequest')
      return { id: g.id, name: listed(SHELF_GROUPS, g.name), items: take(g.items) }
    })
    if (new Set(groups.map((g) => g.id)).size !== groups.length) throw new DomainError('badRequest')
    s.shelf = { rev: s.shelf.rev + 1, loose, groups }
    this.setMeta('settings', JSON.stringify(s))
    return null
  }

  private saveTemplate(cmd: Extract<Command, { type: 'saveTemplate' }>): Record<string, unknown> {
    const p = checkStep(cmd)
    const now = this.now()
    if (cmd.id) {
      const t = one(this.db, 'SELECT id FROM templates WHERE id = ? AND archived_at IS NULL', String(cmd.id))
      if (!t) throw new DomainError('notFound')
      this.db.run('UPDATE templates SET name = ?, duration_ms = ?, value = ?, version = version + 1, updated_at = ? WHERE id = ?', p.name, p.durationMs, p.value, now, cmd.id)
      return { templateId: cmd.id }
    }
    this.room('templates', 'archived_at IS NULL')
    const id = this.newId()
    this.db.run(
      "INSERT INTO templates (id, name, icon, duration_ms, value, version, created_at, updated_at) VALUES (?, ?, '', ?, ?, 1, ?, ?)",
      id,
      p.name,
      p.durationMs,
      p.value,
      now,
      now,
    )
    return { templateId: id }
  }

  private saveRoutine(cmd: Extract<Command, { type: 'saveRoutine' }>): Record<string, unknown> {
    const name = listed(ROUTINES, cmd.name)
    if (!Array.isArray(cmd.steps) || cmd.steps.length < 1 || cmd.steps.length > 20) throw new DomainError('stepsInvalid')
    const steps = cmd.steps.map(checkStep)
    const now = this.now()
    if (cmd.id) {
      const r = one(this.db, 'SELECT id FROM routines WHERE id = ? AND archived_at IS NULL', String(cmd.id))
      if (!r) throw new DomainError('notFound')
      this.db.run('UPDATE routines SET name = ?, steps = ?, version = version + 1, updated_at = ? WHERE id = ?', name, JSON.stringify(steps), now, cmd.id)
      return { routineId: cmd.id }
    }
    this.room('routines', 'archived_at IS NULL')
    const id = this.newId()
    this.db.run('INSERT INTO routines (id, name, steps, version, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)', id, name, JSON.stringify(steps), now, now)
    return { routineId: id }
  }

  private routine(id: string): RoutinePayload {
    const r = one<{ id: string; name: string; steps: string }>(this.db, 'SELECT id, name, steps FROM routines WHERE id = ? AND archived_at IS NULL', String(id))
    if (!r) throw new DomainError('notFound')
    return { routineId: r.id, name: r.name, steps: JSON.parse(r.steps) as StepParams[] }
  }

  // ── Tasks: creation and timers ────────────────────────────────────────────

  task(id: string): TaskRow {
    const t = one<TaskRow>(this.db, 'SELECT * FROM tasks WHERE id = ?', String(id))
    if (!t) throw new DomainError('notFound')
    return t
  }

  private segments(t: TaskRow, attempt = t.attempt): Segment[] {
    return this.db
      .all<{ start_at: number; end_at: number | null }>('SELECT start_at, end_at FROM segments WHERE task_id = ? AND attempt = ? ORDER BY start_at', t.id, attempt)
      .map((s) => ({ start: s.start_at, end: s.end_at }))
  }

  private createTask(
    childId: string,
    p: StepParams,
    extra: { origin: TaskRow['origin']; templateId?: string | null; scheduleId?: string | null; runId?: string | null; stepIndex?: number | null },
  ): string {
    const id = this.newId()
    this.db.run(
      `INSERT INTO tasks (id, child_id, origin, template_id, schedule_id, run_id, step_index, name, icon, initial_duration_ms, duration_ms, value, state, version, attempt, gen, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 'ready', 1, 1, 0, ?)`,
      id,
      childId,
      extra.origin,
      extra.templateId ?? p.templateId ?? null,
      extra.scheduleId ?? null,
      extra.runId ?? null,
      extra.stepIndex ?? null,
      p.name,
      p.durationMs,
      p.durationMs,
      p.value,
      this.now(),
    )
    return id
  }

  /** Starts a ready task at `startAt` (the scheduled instant, or now). One open task per child. */
  private startTaskRow(taskId: string, startAt: number): void {
    const t = this.task(taskId)
    const busy = one<{ id: string }>(this.db, `SELECT id FROM tasks WHERE child_id = ? AND state IN ${OPEN}`, t.child_id)
    if (busy) throw new DomainError('childBusy', { taskId: busy.id })
    this.db.run(
      "UPDATE tasks SET state = 'running', started_at = ?, version = version + 1, gen = gen + 1 WHERE id = ? AND state = 'ready'",
      startAt,
      t.id,
    )
    this.db.run('INSERT INTO segments (task_id, attempt, start_at) VALUES (?, ?, ?)', t.id, t.attempt, startAt)
    this.attemptStarted(t.id, startAt, 'start')
  }

  /** Alerts and checks for a new attempt (start or restart). */
  private attemptStarted(taskId: string, startAt: number, kind: 'start' | 'restarted'): void {
    const t = this.task(taskId)
    this.planTimers(t.id)
    this.job(`noack:${t.id}:${t.attempt}`, 'noack', startAt + Math.min(NOACK_MAX_MS, Math.floor(t.duration_ms / 2)), { taskId: t.id, attempt: t.attempt })
    const n = this.pushTo('child', t.child_id, kind, `start:${t.id}:${t.attempt}`, { taskId: t.id, attempt: t.attempt })
    if (n === 0 && !this.childOnline(t.child_id)) {
      this.notice('deliveryImpossible', `${t.id}:${t.attempt}`, t.child_id, t.id, {})
      this.pushTo('parent', null, 'deliveryImpossible', `impossible:${t.id}:${t.attempt}`, { taskId: t.id, attempt: t.attempt })
    }
  }

  /**
   * Re-plans the reminders and the deadline of a running task. Only
   * thresholds below the duration, still ahead and not yet given in this
   * attempt are kept; a paused or closed task has none.
   */
  private planTimers(taskId: string): void {
    const t = this.task(taskId)
    this.db.run("UPDATE jobs SET state = 'stale' WHERE task_id = ? AND state = 'pending' AND kind IN ('warn', 'deadline')", t.id)
    if (t.state !== 'running') return
    const now = this.now()
    const T = activeMs(this.segments(t), now)
    const D = t.duration_ms
    const s = this.settings()
    // A reminder already accepted by the push service for a device is not repeated
    // there (checked when the job fires), so every future threshold is planned.
    for (const thr of WARN_THRESHOLDS) {
      if ((thr === 120_000 && !s.warn120) || (thr === 30_000 && !s.warn30)) continue
      if (thr >= D || D - T <= thr) continue
      this.job(`warn:${t.id}:${t.attempt}:${thr}:${t.gen}`, 'warn', now + (D - thr - T), { taskId: t.id, attempt: t.attempt, gen: t.gen, ref: String(thr) })
    }
    // The deadline is always planned, at once if it already passed (a late alarm,
    // or a duration shortened below the time used). Its alert is keyed by the
    // deadline itself, so a deadline already alerted is never repeated.
    this.job(`deadline:${t.id}:${t.attempt}:${t.gen}`, 'deadline', now + Math.max(0, D - T), { taskId: t.id, attempt: t.attempt, gen: t.gen })
  }

  /**
   * Plans a job. Re-planning the same event (same key) revives an entry that
   * was invalidated but never ran, with its new due time; an entry that
   * already ran is never repeated.
   */
  private job(key: string, kind: JobRow['kind'], due: number, o: { taskId?: string; attempt?: number; gen?: number; ref?: string }): void {
    this.db.run(
      `INSERT INTO jobs (key, kind, due_at, task_id, attempt, gen, ref, state) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
       ON CONFLICT (key) DO UPDATE SET due_at = excluded.due_at, state = 'pending' WHERE jobs.state = 'stale' AND jobs.done_at IS NULL`,
      key,
      kind,
      due,
      o.taskId ?? null,
      o.attempt ?? null,
      o.gen ?? null,
      o.ref ?? null,
    )
  }

  private checkVersion(t: TaskRow, version: number, states: TaskRow['state'][]): void {
    if (!states.includes(t.state)) throw new DomainError('wrongState', { state: t.state })
    if (version !== t.version) throw new DomainError('conflict', { version: t.version, state: t.state })
  }

  private closeOpenSegment(t: TaskRow, at: number, cause: string): void {
    this.db.run('UPDATE segments SET end_at = ?, end_cause = ? WHERE task_id = ? AND attempt = ? AND end_at IS NULL', at, cause, t.id, t.attempt)
  }

  /** Saves or updates the template of a step when asked; returns the template id to record. */
  private templateFor(p: StepParams, save: boolean | undefined, update: boolean | undefined): string | null {
    let templateId = p.templateId ?? null
    if (templateId) {
      const tpl = one(this.db, 'SELECT id FROM templates WHERE id = ? AND archived_at IS NULL', templateId)
      if (!tpl) throw new DomainError('notFound')
      if (update) this.saveTemplate({ type: 'saveTemplate', id: templateId, ...p })
    } else if (save) {
      templateId = String(this.saveTemplate({ type: 'saveTemplate', ...p }).templateId)
    }
    return templateId
  }

  private startTask(cmd: Extract<Command, { type: 'startTask' }>): Record<string, unknown> {
    const c = this.child(cmd.childId)
    const p = checkStep(cmd.task)
    const templateId = this.templateFor(p, cmd.saveTemplate, cmd.updateTemplate)
    const id = this.createTask(c.id, p, { origin: 'manual', templateId })
    this.startTaskRow(id, this.now())
    return { taskId: id }
  }

  private pause(taskId: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['running'])
    this.closeOpenSegment(t, this.now(), 'pause')
    this.db.run("UPDATE tasks SET state = 'paused', version = version + 1, gen = gen + 1 WHERE id = ?", t.id)
    this.planTimers(t.id)
    return { taskId: t.id }
  }

  private resume(taskId: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['paused'])
    this.db.run('INSERT INTO segments (task_id, attempt, start_at) VALUES (?, ?, ?)', t.id, t.attempt, this.now())
    this.db.run("UPDATE tasks SET state = 'running', version = version + 1, gen = gen + 1 WHERE id = ?", t.id)
    this.planTimers(t.id)
    return { taskId: t.id }
  }

  private changeDuration(taskId: string, version: number, durationMs: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['running', 'paused'])
    const d = int(durationMs, 10_000, 24 * 3600_000, 'durationInvalid')
    if (d === t.duration_ms) throw new DomainError('noChange')
    this.db.run('UPDATE tasks SET duration_ms = ?, version = version + 1, gen = gen + 1 WHERE id = ?', d, t.id)
    this.planTimers(t.id)
    const nt = this.task(t.id)
    // Shortened below the time already used: the time-up alerts (child and parent)
    // say it, once; a separate "duration changed" would only add a second message.
    const passed = activeMs(this.segments(nt), this.now()) >= d
    // An earlier "duration changed" still waiting (a retry) describes a replaced duration.
    this.db.run("UPDATE deliveries SET status = 'skipped', error = 'replaced' WHERE task_id = ? AND kind = 'durationChanged' AND status = 'queued'", t.id)
    if (!passed) this.pushTo('child', t.child_id, 'durationChanged', `duration:${t.id}:${t.attempt}:${nt.gen}`, { taskId: t.id, attempt: t.attempt })
    return { taskId: t.id, durationMs: d }
  }

  private restart(taskId: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['running', 'paused', 'awaiting'])
    const now = this.now()
    this.closeOpenSegment(t, now, 'restart')
    this.db.run(
      `UPDATE tasks SET state = 'running', attempt = attempt + 1, emitted = '[]', frozen_ms = NULL, frozen_at = NULL, received_at = NULL,
       opened_at = NULL, noack_at = NULL, deadline_at = NULL, started_at = ?, version = version + 1, gen = gen + 1 WHERE id = ?`,
      now,
      t.id,
    )
    this.db.run("UPDATE jobs SET state = 'stale' WHERE task_id = ? AND state = 'pending'", t.id)
    this.dismissNoticesFor(`${t.id}:${t.attempt}`) // delivery notices of the old attempt
    this.db.run('INSERT INTO segments (task_id, attempt, start_at) VALUES (?, ?, ?)', t.id, t.attempt + 1, now)
    this.attemptStarted(t.id, now, 'restarted')
    return { taskId: t.id, attempt: t.attempt + 1 }
  }

  private cancel(taskId: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['running', 'paused', 'awaiting'])
    const now = this.now()
    this.closeOpenSegment(t, now, 'cancel')
    this.db.run("UPDATE tasks SET state = 'cancelled', closed_at = ?, version = version + 1, gen = gen + 1 WHERE id = ?", now, t.id)
    this.db.run("UPDATE jobs SET state = 'stale' WHERE task_id = ? AND state = 'pending'", t.id)
    this.dismissNoticesFor(`${t.id}:${t.attempt}`)
    this.pushTo('child', t.child_id, 'cancelled', `cancelled:${t.id}`, { taskId: t.id, attempt: t.attempt })
    return { taskId: t.id, ...this.afterStep(t, false) }
  }

  private returnTask(taskId: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    this.checkVersion(t, version, ['awaiting'])
    this.db.run('INSERT INTO segments (task_id, attempt, start_at) VALUES (?, ?, ?)', t.id, t.attempt, this.now())
    this.db.run("UPDATE tasks SET state = 'running', frozen_ms = NULL, frozen_at = NULL, version = version + 1, gen = gen + 1 WHERE id = ?", t.id)
    this.planTimers(t.id)
    const nt = this.task(t.id)
    // A later tap may return this same attempt to awaiting. Retire the earlier request now.
    this.db.run("UPDATE deliveries SET status = 'skipped', error = 'replaced' WHERE task_id = ? AND kind = 'declared' AND status = 'queued'", t.id)
    this.pushTo('child', t.child_id, 'returned', `returned:${t.id}:${t.attempt}:${nt.gen}`, { taskId: t.id, attempt: t.attempt })
    return { taskId: t.id }
  }

  // ── The child's tap ───────────────────────────────────────────────────────

  /**
   * «Já terminei!». The device stores the tap instant (estimated in server
   * time) and a unique id, and sends it as soon as it can. A tap received
   * within a few seconds is confirmed; a late one is applied with its
   * estimated time but marked uncertain, and the parent picks the time to use.
   * A tap for an older attempt never touches the current one.
   */
  private declare(actor: Actor, cmd: Extract<Command, { type: 'declare' }>): Record<string, unknown> {
    const id = cmd.declarationId
    if (typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id)) throw new DomainError('badRequest')
    const prior = one<{ status: string; task_id: string }>(this.db, 'SELECT status, task_id FROM declarations WHERE id = ?', id)
    if (prior) return { status: prior.status, taskId: prior.task_id }
    const t = this.task(cmd.taskId)
    if (t.child_id !== actor.childId) throw new DomainError('notFound')
    const now = this.now()
    const tapAt = typeof cmd.tapAt === 'number' && Number.isFinite(cmd.tapAt) ? Math.round(cmd.tapAt) : now
    const delay = typeof cmd.delayMs === 'number' && Number.isFinite(cmd.delayMs) && cmd.delayMs >= 0 ? Math.round(cmd.delayMs) : null
    const record = (status: string, confidence: string, estimate: number | null, receipt: number | null) =>
      this.db.run(
        'INSERT INTO declarations (id, task_id, attempt, device_id, tap_at, received_at, delay_ms, confidence, estimate_ms, receipt_ms, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        t.id,
        int(cmd.attempt, 1, 100_000, 'badRequest'),
        actor.deviceId,
        tapAt,
        now,
        delay,
        confidence,
        estimate,
        receipt,
        status,
      )

    if (cmd.attempt !== t.attempt || (t.state !== 'running' && t.state !== 'paused' && t.state !== 'awaiting')) {
      record('stale', 'uncertain', null, null)
      this.notice('staleDeclaration', id, t.child_id, t.id, { attempt: cmd.attempt })
      return { status: 'stale', taskId: t.id }
    }
    if (t.state === 'awaiting') {
      record('duplicate', 'uncertain', null, null)
      return { status: 'duplicate', taskId: t.id }
    }

    // A tap made before the parent's last "keep going" belongs to the earlier round
    // (another device offline, say): it changes nothing. The round on the child's
    // screen decides; a tap stored by an older app, without it, is judged by its time.
    const sentBackAt = this.lastReturnAt(t)
    const earlier = typeof cmd.round === 'number' ? cmd.round < this.roundOf(t) : sentBackAt !== null && tapAt < sentBackAt
    if (earlier) {
      record('stale', 'uncertain', null, null)
      this.notice('staleDeclaration', id, t.child_id, t.id, { attempt: cmd.attempt, reason: 'returned' })
      return { status: 'stale', taskId: t.id }
    }

    const segs = this.segments(t)
    // The time of a tap in this round never goes back before the round began.
    const roundStart = sentBackAt ?? (segs.length ? segs[0].start : (t.started_at ?? now))
    const confirmed = delay !== null && delay <= CONFIRM_WINDOW_MS && Math.abs(now - tapAt) <= CONFIRM_WINDOW_MS
    const lower = confirmed ? Math.max(roundStart, now - CONFIRM_WINDOW_MS) : roundStart
    const freezeAt = Math.min(Math.max(tapAt, lower), now)
    const receiptMs = activeMs(segs, now)
    const estimateMs = activeMs(segs, freezeAt)
    record('applied', confirmed ? 'confirmed' : 'uncertain', estimateMs, receiptMs)
    // The time stays at the tap: later segments are cut there.
    this.db.run('DELETE FROM segments WHERE task_id = ? AND attempt = ? AND start_at >= ?', t.id, t.attempt, freezeAt)
    this.db.run(
      "UPDATE segments SET end_at = ?, end_cause = 'declared' WHERE task_id = ? AND attempt = ? AND (end_at IS NULL OR end_at > ?)",
      freezeAt,
      t.id,
      t.attempt,
      freezeAt,
    )
    this.db.run(
      `UPDATE tasks SET state = 'awaiting', frozen_ms = ?, frozen_at = ?, received_at = COALESCE(received_at, ?), opened_at = COALESCE(opened_at, ?),
       version = version + 1, gen = gen + 1 WHERE id = ?`,
      estimateMs,
      freezeAt,
      freezeAt,
      freezeAt,
      t.id,
    )
    this.db.run("UPDATE jobs SET state = 'stale' WHERE task_id = ? AND state = 'pending'", t.id)
    const nt = this.task(t.id)
    // A valid tap confirms opening and supersedes any previous request to keep going.
    this.dismissNoticesFor(`${t.id}:${t.attempt}`)
    this.db.run("UPDATE deliveries SET status = 'skipped', error = 'replaced' WHERE task_id = ? AND kind = 'returned' AND status = 'queued'", t.id)
    this.pushTo('parent', null, 'declared', `declared:${t.id}:${t.attempt}:${nt.gen}`, { taskId: t.id, attempt: t.attempt })
    return { status: 'applied', taskId: t.id, confidence: confirmed ? 'confirmed' : 'uncertain', frozenMs: estimateMs }
  }

  /** Times the parent sent this attempt back: each one followed an applied tap. */
  private roundOf(t: TaskRow): number {
    const applied = one<{ n: number }>(this.db, "SELECT COUNT(*) AS n FROM declarations WHERE task_id = ? AND attempt = ? AND status = 'applied'", t.id, t.attempt)!.n
    // While awaiting, the latest applied tap opened no new round yet.
    return t.state === 'awaiting' ? Math.max(0, applied - 1) : applied
  }

  /**
   * When the parent last sent this attempt back, if ever (called while running or
   * paused). The clock stands still while awaiting, so the first segment that starts
   * after the latest applied tap was received is the return; later ones may be
   * ordinary resumes. A tap received during a pause need not have closed a segment.
   */
  private lastReturnAt(t: TaskRow): number | null {
    return (
      one<{ at: number | null }>(
        this.db,
        `SELECT MIN(s.start_at) AS at FROM segments s
         WHERE s.task_id = ? AND s.attempt = ? AND s.start_at >= (
           SELECT MAX(received_at) FROM declarations
           WHERE task_id = ? AND attempt = ? AND status = 'applied'
         )`,
        t.id,
        t.attempt,
        t.id,
        t.attempt,
      )?.at ?? null
    )
  }

  private currentDeclaration(t: TaskRow): DeclarationView | null {
    if (t.state !== 'awaiting') return null
    const d = one<{ id: string; tap_at: number; received_at: number; confidence: 'confirmed' | 'uncertain'; estimate_ms: number; receipt_ms: number }>(
      this.db,
      "SELECT * FROM declarations WHERE task_id = ? AND attempt = ? AND status = 'applied' ORDER BY received_at DESC LIMIT 1",
      t.id,
      t.attempt,
    )
    return d ? { id: d.id, tapAt: d.tap_at, receivedAt: d.received_at, confidence: d.confidence, estimateMs: d.estimate_ms, receiptMs: d.receipt_ms } : null
  }

  // ── Decisions ─────────────────────────────────────────────────────────────

  private evaluate(_actor: Actor, cmd: Extract<Command, { type: 'evaluate' }>): Record<string, unknown> {
    const t = this.task(cmd.taskId)
    this.checkVersion(t, cmd.version, ['running', 'paused', 'awaiting'])
    if (!['approve', 'reject', 'neutral'].includes(cmd.decision)) throw new DomainError('badRequest')
    const note = noteText(cmd.note)
    const now = this.now()
    let T: number
    let completedAt: number
    let basis: string | null = null
    if (t.state === 'awaiting') {
      const d = this.currentDeclaration(t)
      if (d && d.confidence === 'uncertain') {
        if (cmd.timeBasis !== 'estimate' && cmd.timeBasis !== 'receipt') throw new DomainError('timeBasisRequired', { estimateMs: d.estimateMs, receiptMs: d.receiptMs })
        basis = cmd.timeBasis
      }
      T = basis === 'receipt' && d ? d.receiptMs : t.frozen_ms!
      completedAt = basis === 'receipt' && d ? d.receivedAt : t.frozen_at!
    } else {
      T = activeMs(this.segments(t), now)
      completedAt = now
    }
    const points = pointsFor(cmd.decision, T, t.duration_ms, t.value)
    // The parent confirmed a specific amount; only the server computes the award. A
    // request without it comes from an outdated app and is refused, not trusted.
    if (typeof cmd.expectedPoints !== 'number') throw new DomainError('updateRequired')
    if (cmd.expectedPoints !== points) throw new DomainError('pointsChanged', { points })
    if (t.state !== 'awaiting') this.closeOpenSegment(t, now, 'evaluated')
    const evalId = this.newId()
    this.db.run(
      `INSERT INTO evaluations (id, task_id, attempt, revision, active_ms, duration_ms, value, rule_version, proposal, decision, points, note, time_basis, completed_at, author, at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'parent', ?)`,
      evalId,
      t.id,
      t.attempt,
      T,
      t.duration_ms,
      t.value,
      RULE_VERSION,
      proposal(T, t.duration_ms, t.value),
      cmd.decision,
      points,
      note,
      basis,
      completedAt,
      now,
    )
    this.db.run("UPDATE tasks SET state = 'evaluated', closed_at = ?, version = version + 1, gen = gen + 1 WHERE id = ?", now, t.id)
    this.db.run("UPDATE jobs SET state = 'stale' WHERE task_id = ? AND state = 'pending'", t.id)
    this.dismissNoticesFor(`${t.id}:${t.attempt}`)
    this.append(t.child_id, { kind: 'task', origin: `task:${t.id}`, rev: 1, delta: points, label: t.name, note })
    this.pushTo('child', t.child_id, 'result', `result:${t.id}:1`, { taskId: t.id, attempt: t.attempt })
    return { taskId: t.id, points, balance: this.balance(t.child_id), ...this.afterStep(t, !!cmd.next) }
  }

  /** After a routine step closes: the next one becomes ready, or starts when the parent chose to. */
  private afterStep(t: TaskRow, startNext: boolean): Record<string, unknown> {
    if (!t.run_id || t.step_index === null) return {}
    const run = one<{ id: string; steps: string; state: string }>(this.db, 'SELECT id, steps, state FROM runs WHERE id = ?', t.run_id)
    if (!run || run.state !== 'active') return {}
    const steps = JSON.parse(run.steps) as StepParams[]
    const next = t.step_index + 1
    if (next >= steps.length) {
      this.db.run("UPDATE runs SET state = 'done', closed_at = ? WHERE id = ?", this.now(), run.id)
      return { routineDone: true }
    }
    const nextId = this.createTask(t.child_id, steps[next], { origin: 'routine', runId: run.id, stepIndex: next })
    this.db.run('UPDATE runs SET position = ? WHERE id = ?', next, run.id)
    if (startNext) this.startTaskRow(nextId, this.now())
    return { nextTaskId: nextId, nextStarted: startNext }
  }

  private currentEval(taskId: string): EvalRow {
    const e = one<EvalRow>(this.db, 'SELECT * FROM evaluations WHERE task_id = ? ORDER BY revision DESC LIMIT 1', taskId)
    if (!e) throw new DomainError('wrongState', { state: 'notEvaluated' })
    return e
  }

  private revise(_actor: Actor, taskId: string, decision: Decision, note: string | undefined, reason: string | undefined, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    if (t.state !== 'evaluated') throw new DomainError('wrongState', { state: t.state })
    if (t.deleted_at !== null) throw new DomainError('alreadyVoided')
    if (!['approve', 'reject', 'neutral'].includes(decision)) throw new DomainError('badRequest')
    const cur = this.currentEval(t.id)
    this.expectTaskVersion(t, version, cur)
    const n = note === undefined ? cur.note : noteText(note)
    if (decision === cur.decision) {
      if (n === cur.note) throw new DomainError('noChange')
      this.setNote(t, cur, n)
      return { taskId: t.id, balance: this.balance(t.child_id) }
    }
    const points = pointsFor(decision, cur.active_ms, cur.duration_ms, cur.value)
    const rev = cur.revision + 1
    this.db.run(
      `INSERT INTO evaluations (id, task_id, attempt, revision, active_ms, duration_ms, value, rule_version, proposal, decision, points, note, time_basis, completed_at, author, at, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'parent', ?, ?)`,
      this.newId(),
      t.id,
      cur.attempt,
      rev,
      cur.active_ms,
      cur.duration_ms,
      cur.value,
      RULE_VERSION,
      cur.proposal,
      decision,
      points,
      n,
      cur.time_basis,
      cur.completed_at,
      this.now(),
      reason ? noteText(reason) : null,
    )
    const origin = `task:${t.id}`
    const diff = points - this.net(origin)
    if (diff !== 0) this.correct(t.child_id, origin, rev, 'correction', diff, t.name, n)
    this.db.run('UPDATE tasks SET version = version + 1 WHERE id = ?', t.id)
    this.pushTo('child', t.child_id, 'result', `result:${t.id}:${rev}`, { taskId: t.id, attempt: t.attempt })
    return { taskId: t.id, points, balance: this.balance(t.child_id) }
  }

  /** Changing only the note never moves points. */
  private editNote(taskId: string, note: string, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    if (t.state !== 'evaluated' || t.deleted_at !== null) throw new DomainError('wrongState', { state: t.state })
    const cur = this.currentEval(t.id)
    this.expectTaskVersion(t, version, cur)
    const n = noteText(note)
    if (n === cur.note) throw new DomainError('noChange')
    this.setNote(t, cur, n)
    return { taskId: t.id }
  }

  /** A note edit moves no points but advances the task version, so an older form is refused. */
  private setNote(t: TaskRow, cur: EvalRow, note: string): void {
    this.db.run('UPDATE evaluations SET note = ? WHERE id = ?', note, cur.id)
    this.db.run('UPDATE tasks SET version = version + 1 WHERE id = ?', t.id)
  }

  /**
   * Corrections of a review state the task version the parent saw. Every change
   * after the decision (new decision, note, deletion) advances it.
   */
  private expectTaskVersion(t: TaskRow, version: unknown, cur: EvalRow): void {
    this.expectRevision(t.version, version, { version: t.version, decision: cur.decision, note: cur.note })
  }

  private voidEvaluation(_actor: Actor, taskId: string, reason: string | undefined, version: number): Record<string, unknown> {
    const t = this.task(taskId)
    if (t.state !== 'evaluated') throw new DomainError('wrongState', { state: t.state })
    if (t.deleted_at !== null) throw new DomainError('alreadyVoided')
    const cur = this.currentEval(t.id)
    this.expectTaskVersion(t, version, cur)
    const rev = cur.revision + 1
    this.db.run(
      `INSERT INTO evaluations (id, task_id, attempt, revision, active_ms, duration_ms, value, rule_version, proposal, decision, points, note, time_basis, completed_at, author, at, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'void', 0, ?, ?, ?, 'parent', ?, ?)`,
      this.newId(),
      t.id,
      cur.attempt,
      rev,
      cur.active_ms,
      cur.duration_ms,
      cur.value,
      RULE_VERSION,
      cur.proposal,
      cur.note,
      cur.time_basis,
      cur.completed_at,
      this.now(),
      reason ? noteText(reason) : null,
    )
    const origin = `task:${t.id}`
    this.correct(t.child_id, origin, rev, 'void', -this.net(origin), t.name, '')
    this.db.run('UPDATE tasks SET deleted_at = ?, version = version + 1 WHERE id = ?', this.now(), t.id)
    return { taskId: t.id, balance: this.balance(t.child_id) }
  }

  // ── Routines and schedules ────────────────────────────────────────────────

  private beginRun(childId: string, r: RoutinePayload, startAt: number, scheduleId: string | null): string {
    const runId = this.newId()
    this.db.run(
      "INSERT INTO runs (id, routine_id, child_id, name, steps, position, state, created_at) VALUES (?, ?, ?, ?, ?, 0, 'active', ?)",
      runId,
      r.routineId,
      childId,
      r.name,
      JSON.stringify(r.steps),
      this.now(),
    )
    const taskId = this.createTask(childId, r.steps[0], { origin: scheduleId ? 'schedule' : 'routine', runId, stepIndex: 0, scheduleId })
    this.startTaskRow(taskId, startAt)
    return taskId
  }

  private startRoutine(childId: string, routineId: string): Record<string, unknown> {
    this.child(childId)
    const r = this.routine(routineId)
    return { taskId: this.beginRun(childId, r, this.now(), null) }
  }

  private endRoutine(runId: string): null {
    const run = one<{ id: string; state: string }>(this.db, 'SELECT id, state FROM runs WHERE id = ?', String(runId))
    if (!run) throw new DomainError('notFound')
    if (run.state !== 'active') throw new DomainError('wrongState', { state: run.state })
    this.db.run("UPDATE runs SET state = 'ended', closed_at = ? WHERE id = ?", this.now(), run.id)
    this.db.run("UPDATE tasks SET state = 'cancelled', closed_at = ?, version = version + 1 WHERE run_id = ? AND state = 'ready'", this.now(), run.id)
    return null
  }

  private resolveWhen(date: string, time: string, choice: number | undefined): { due: number; date: string; time: string; zone: string } {
    const zone = this.settings().zone
    const r = resolveLocal(String(date), String(time), zone)
    let due: number
    if (r.kind === 'invalid') throw new DomainError('timeInvalid')
    if (r.kind === 'nonexistent') throw new DomainError('timeNonexistent')
    if (r.kind === 'ambiguous') {
      if (choice === undefined || !r.options.includes(choice)) throw new DomainError('timeAmbiguous', { options: r.options })
      due = choice
    } else due = r.instant
    if (due <= this.now()) throw new DomainError('timeInPast')
    return { due, date: String(date), time: String(time), zone }
  }

  private schedule(cmd: Extract<Command, { type: 'schedule' }>): Record<string, unknown> {
    this.child(cmd.childId)
    this.room('schedules', "state IN ('pending', 'conflict', 'missed')")
    const when = this.resolveWhen(cmd.date, cmd.time, cmd.choice)
    let payload: StepParams | RoutinePayload
    if (cmd.kind === 'task') {
      // The date was validated first; the template change happens in the same transaction.
      const step = checkStep(cmd.task)
      payload = { ...step, templateId: this.templateFor(step, cmd.saveTemplate, cmd.updateTemplate) }
    } else if (cmd.kind === 'routine') payload = this.routine(String(cmd.routineId))
    else throw new DomainError('badRequest')
    const id = this.newId()
    this.db.run(
      "INSERT INTO schedules (id, child_id, kind, payload, local_date, local_time, zone, due_at, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
      id,
      cmd.childId,
      cmd.kind,
      JSON.stringify(payload),
      when.date,
      when.time,
      when.zone,
      when.due,
      this.now(),
    )
    this.job(`schedule:${id}:${when.due}`, 'schedule', when.due, { ref: id })
    return { scheduleId: id, dueAt: when.due }
  }

  private scheduleRow(id: string): ScheduleRow {
    const s = one<ScheduleRow>(this.db, 'SELECT * FROM schedules WHERE id = ?', String(id))
    if (!s) throw new DomainError('notFound')
    return s
  }

  private reschedule(cmd: Extract<Command, { type: 'reschedule' }>): Record<string, unknown> {
    const s = this.scheduleRow(cmd.scheduleId)
    if (!['pending', 'conflict', 'missed'].includes(s.state)) throw new DomainError('wrongState', { state: s.state })
    const when = this.resolveWhen(cmd.date, cmd.time, cmd.choice)
    this.db.run("UPDATE jobs SET state = 'stale' WHERE kind = 'schedule' AND ref = ? AND state = 'pending'", s.id)
    this.db.run(
      "UPDATE schedules SET local_date = ?, local_time = ?, zone = ?, due_at = ?, state = 'pending', closed_at = NULL WHERE id = ?",
      when.date,
      when.time,
      when.zone,
      when.due,
      s.id,
    )
    this.job(`schedule:${s.id}:${when.due}`, 'schedule', when.due, { ref: s.id })
    this.dismissNoticesFor(s.id)
    return { scheduleId: s.id, dueAt: when.due }
  }

  private launchSchedule(s: ScheduleRow, startAt: number): string {
    let taskId: string
    if (s.kind === 'task') {
      taskId = this.createTask(s.child_id, JSON.parse(s.payload) as StepParams, { origin: 'schedule', scheduleId: s.id })
      this.startTaskRow(taskId, startAt)
    } else {
      taskId = this.beginRun(s.child_id, JSON.parse(s.payload) as RoutinePayload, startAt, s.id)
    }
    this.db.run("UPDATE schedules SET state = 'started', task_id = ?, closed_at = ? WHERE id = ?", taskId, this.now(), s.id)
    this.dismissNoticesFor(s.id)
    return taskId
  }

  private startScheduleNow(id: string): Record<string, unknown> {
    const s = this.scheduleRow(id)
    if (!['pending', 'conflict', 'missed'].includes(s.state)) throw new DomainError('wrongState', { state: s.state })
    this.db.run("UPDATE jobs SET state = 'stale' WHERE kind = 'schedule' AND ref = ? AND state = 'pending'", s.id)
    return { taskId: this.launchSchedule(s, this.now()) }
  }

  private firstDuration(s: ScheduleRow): number {
    const p = JSON.parse(s.payload) as StepParams | RoutinePayload
    return 'steps' in p ? p.steps[0].durationMs : p.durationMs
  }

  // ── Time-driven jobs ──────────────────────────────────────────────────────

  /** Runs every job already due, in order. Returns whether anything changed. */
  runDue(limit = 50): boolean {
    return this.db.tx(() => {
      const now = this.now()
      let changed = this.catchUp(now)
      const jobs = this.db.all<JobRow>("SELECT * FROM jobs WHERE state = 'pending' AND due_at <= ? ORDER BY due_at, key LIMIT ?", now, limit)
      for (const j of jobs) {
        const ok = this.fire(j, now)
        this.db.run('UPDATE jobs SET state = ?, done_at = ? WHERE key = ?', ok ? 'done' : 'stale', now, j.key)
        changed = changed || ok
      }
      if (changed) this.bump()
      return changed
    })
  }

  private fire(j: JobRow, now: number): boolean {
    if (j.kind === 'boundary') return false // catchUp() already applied it
    if (j.kind === 'schedule') return this.fireSchedule(j, now)
    const t = one<TaskRow>(this.db, 'SELECT * FROM tasks WHERE id = ?', j.task_id)
    if (!t || t.attempt !== j.attempt) return false
    if (j.kind === 'noack') {
      if ((t.state !== 'running' && t.state !== 'paused') || t.received_at !== null || t.noack_at !== null) return false
      this.db.run('UPDATE tasks SET noack_at = ? WHERE id = ?', now, t.id)
      this.notice('noConfirm', `${t.id}:${t.attempt}`, t.child_id, t.id, {})
      this.pushTo('parent', null, 'noConfirm', `noack:${t.id}:${t.attempt}`, { taskId: t.id, attempt: t.attempt })
      return true
    }
    if (t.state !== 'running' || t.gen !== j.gen) return false
    const T = activeMs(this.segments(t), now)
    if (j.kind === 'warn') {
      const thr = Number(j.ref)
      // A late alarm skips reminders that are no longer useful.
      if (T >= t.duration_ms) return false
      // The 2-minute reminder is not sent once the 30-second one is due.
      if (thr === 120_000 && t.duration_ms - T <= 30_000) return false
      // A reminder counts as given for a device once the push service accepted it
      // (NOTIFICATIONS.md). A refused one is sent again at the threshold of a new
      // deadline; a device that already got it is skipped.
      const kind: PushKind = thr === 120_000 ? 'warn120' : 'warn30'
      const event = `warn:${t.id}:${t.attempt}:${thr}:${t.duration_ms}`
      for (const d of this.recipients('child', t.child_id)) {
        const given = one(this.db, "SELECT 1 AS x FROM deliveries WHERE device_id = ? AND task_id = ? AND attempt = ? AND kind = ? AND status = 'sent'", d.id, t.id, t.attempt, kind)
        if (!given) this.queueDelivery(d, kind, event, { taskId: t.id, attempt: t.attempt })
      }
      return true
    }
    // Deadline: only the state and the alerts change. Points never move here.
    this.db.run('UPDATE tasks SET deadline_at = COALESCE(deadline_at, ?) WHERE id = ?', j.due_at, t.id)
    // Keyed by the deadline itself (the duration), not by the generation: a pause
    // and resume past the deadline repeats nothing, and a new duration is a new deadline.
    this.pushTo('child', t.child_id, 'timeUpChild', `deadline:${t.id}:${t.attempt}:${t.duration_ms}`, { taskId: t.id, attempt: t.attempt })
    this.pushTo('parent', null, 'checkTaskParent', `deadlineP:${t.id}:${t.attempt}:${t.duration_ms}`, { taskId: t.id, attempt: t.attempt })
    return true
  }

  private fireSchedule(j: JobRow, now: number): boolean {
    const s = one<ScheduleRow>(this.db, 'SELECT * FROM schedules WHERE id = ?', j.ref)
    if (!s || s.state !== 'pending' || s.due_at !== j.due_at) return false
    const busy = one<{ id: string }>(this.db, `SELECT id FROM tasks WHERE child_id = ? AND state IN ${OPEN}`, s.child_id)
    if (busy) {
      // The current task stays; the new one waits for the parent, without running late.
      this.db.run("UPDATE schedules SET state = 'conflict' WHERE id = ?", s.id)
      this.notice('scheduleConflict', s.id, s.child_id, busy.id, { time: s.local_time })
      this.pushTo('parent', null, 'scheduleConflict', `conflict:${s.id}:${s.due_at}`, {})
      return true
    }
    if (now > s.due_at + this.firstDuration(s)) {
      // Recovered after the whole window: propose a new start, never a retroactive penalty.
      this.db.run("UPDATE schedules SET state = 'missed' WHERE id = ?", s.id)
      this.notice('scheduleMissed', s.id, s.child_id, null, { time: s.local_time })
      this.pushTo('parent', null, 'scheduleMissed', `missed:${s.id}:${s.due_at}`, {})
      return true
    }
    this.launchSchedule(s, s.due_at)
    return true
  }

  /** The earliest instant the object must wake up: a job or a delivery. */
  nextWake(): number | null {
    const j = one<{ t: number | null }>(this.db, "SELECT MIN(due_at) AS t FROM jobs WHERE state = 'pending'")?.t ?? null
    const d = one<{ t: number | null }>(this.db, "SELECT MIN(next_at) AS t FROM deliveries WHERE status = 'queued'")?.t ?? null
    if (j === null) return d
    if (d === null) return j
    return Math.min(j, d)
  }

  // ── Notices ───────────────────────────────────────────────────────────────

  private notice(kind: string, ref: string, childId: string | null, taskId: string | null, params: Record<string, string | number>): void {
    this.db.run(
      'INSERT OR IGNORE INTO notices (id, kind, child_id, task_id, ref, params, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      this.newId(),
      kind,
      childId,
      taskId,
      ref,
      JSON.stringify(params),
      this.now(),
    )
  }

  private dismissNoticesFor(ref: string): void {
    this.db.run('UPDATE notices SET dismissed_at = ? WHERE ref = ? AND dismissed_at IS NULL', this.now(), ref)
  }

  // ── Deliveries (Web Push) ─────────────────────────────────────────────────

  private recipients(role: Role, childId: string | null): DeviceRow[] {
    if (role === 'child')
      return this.db.all<DeviceRow>(
        "SELECT * FROM devices WHERE role = 'child' AND child_id = ? AND confirmed_at IS NOT NULL AND revoked_at IS NULL AND alerts = 1 AND push_endpoint IS NOT NULL",
        childId,
      )
    return this.db.all<DeviceRow>("SELECT * FROM devices WHERE role = 'parent' AND revoked_at IS NULL AND alerts = 1 AND push_endpoint IS NOT NULL")
  }

  private childOnline(childId: string): boolean {
    return this.db
      .all<{ id: string }>("SELECT id FROM devices WHERE role = 'child' AND child_id = ? AND confirmed_at IS NOT NULL AND revoked_at IS NULL", childId)
      .some((d) => this.online(d.id))
  }

  private deliveryPossible(childId: string): boolean {
    return this.recipients('child', childId).length > 0 || this.childOnline(childId)
  }

  private queueDelivery(d: DeviceRow, kind: PushKind, event: string, ctx: { taskId?: string; attempt?: number }): void {
    const now = this.now()
    const { title, body } = pushText(kind, d.lang)
    const tag = ctx.taskId ? `${d.role}-${ctx.taskId}` : `${d.role}-${kind}`
    this.db.run(
      // One row per event and device. A row that was accepted, failed for good or is
      // still queued is left alone; one dropped only because it had become stale
      // (never accepted) is queued again, keeping its attempt count.
      `INSERT INTO deliveries (id, event, device_id, kind, task_id, attempt, title, body, url, tag, ttl, urgency, status, next_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '/', ?, ?, ?, 'queued', ?, ?, ?)
       ON CONFLICT (event, device_id) DO UPDATE SET status = 'queued', error = NULL, next_at = excluded.next_at, expires_at = excluded.expires_at
       WHERE deliveries.status = 'skipped' AND deliveries.error = 'stale'`,
      this.newId(),
      event,
      d.id,
      kind,
      ctx.taskId ?? null,
      ctx.attempt ?? null,
      title,
      body,
      tag,
      TTL[kind],
      URGENT.includes(kind) ? 'high' : 'normal',
      now,
      now + TTL[kind] * 1000,
      now,
    )
  }

  private pushTo(role: Role, childId: string | null, kind: PushKind, event: string, ctx: { taskId?: string; attempt?: number }): number {
    const devices = this.recipients(role, childId)
    for (const d of devices) this.queueDelivery(d, kind, event, ctx)
    return devices.length
  }

  private pushToDevice(deviceId: string, kind: PushKind, event: string, ctx: { taskId?: string; attempt?: number }): number {
    const d = one<DeviceRow>(this.db, 'SELECT * FROM devices WHERE id = ? AND revoked_at IS NULL AND push_endpoint IS NOT NULL', deviceId)
    if (!d) return 0
    this.queueDelivery(d, kind, event, ctx)
    return 1
  }

  /** Whether a queued message still matches the task: a pause, a tap or a change makes it obsolete. */
  private stillValid(d: DeliveryRow): boolean {
    if (!d.task_id) return true
    const t = one<TaskRow>(this.db, 'SELECT * FROM tasks WHERE id = ?', d.task_id)
    if (!t) return false
    const same = t.attempt === d.attempt
    switch (d.kind) {
      case 'start':
      case 'restarted':
      case 'durationChanged':
        // A start, restart or duration change retried after the time is up would
        // arrive after "time is up": the time-up alert already says it.
        return same && (t.state === 'running' || t.state === 'paused') && activeMs(this.segments(t), this.now()) < t.duration_ms
      case 'warn120':
      case 'warn30': {
        // Still useful only while the remaining time is within the threshold
        // (a longer duration makes an earlier reminder obsolete).
        // Valid only for the deadline it was planned for, while it is still switched on.
        if (!same || t.state !== 'running' || !d.event.endsWith(`:${t.duration_ms}`)) return false
        const s = this.settings()
        if ((d.kind === 'warn120' && !s.warn120) || (d.kind === 'warn30' && !s.warn30)) return false
        const left = t.duration_ms - activeMs(this.segments(t), this.now())
        return d.kind === 'warn120' ? left > 30_000 && left <= 120_000 : left > 0 && left <= 30_000
      }
      case 'timeUpChild':
      case 'checkTaskParent':
        // Valid only for the deadline it announced (a changed duration replaces it)
        // and while the task is still past that deadline.
        return (
          same &&
          t.state === 'running' &&
          d.event.endsWith(`:${t.duration_ms}`) &&
          activeMs(this.segments(t), this.now()) >= t.duration_ms
        )
      case 'returned':
        return same && t.state === 'running'
      case 'declared':
        return same && t.state === 'awaiting'
      case 'noConfirm':
      case 'deliveryImpossible':
        return same && (t.state === 'running' || t.state === 'paused') && t.received_at === null && t.opened_at === null
      default:
        return true
    }
  }

  /**
   * Takes the messages due now, checks them again and leases them for a
   * minute, so a repeated alarm does not send them twice.
   */
  takeDeliveries(limit = 20): OutgoingPush[] {
    return this.db.tx(() => {
      const now = this.now()
      const rows = this.db.all<DeliveryRow>("SELECT * FROM deliveries WHERE status = 'queued' AND next_at <= ? ORDER BY next_at LIMIT ?", now, limit)
      const out: OutgoingPush[] = []
      for (const d of rows) {
        if (d.expires_at <= now) {
          this.db.run("UPDATE deliveries SET status = 'expired' WHERE id = ?", d.id)
          continue
        }
        const dev = one<DeviceRow>(this.db, 'SELECT * FROM devices WHERE id = ?', d.device_id)
        // Automatic messages follow the device's current alert choice; the test the
        // parent asks for on a device is sent regardless.
        const muted = dev !== undefined && dev !== null && dev.alerts === 0 && d.kind !== 'test'
        if (!dev || dev.revoked_at !== null || !dev.push_endpoint || muted) {
          this.db.run("UPDATE deliveries SET status = 'skipped' WHERE id = ?", d.id)
          continue
        }
        if (!this.stillValid(d)) {
          // Not useful in the task's current state (paused, deadline moved…). It was
          // never accepted, so it may be queued again if the same event applies again.
          this.db.run("UPDATE deliveries SET status = 'skipped', error = 'stale' WHERE id = ?", d.id)
          continue
        }
        this.db.run('UPDATE deliveries SET next_at = ? WHERE id = ?', now + 60_000, d.id)
        out.push({
          id: d.id,
          deviceId: dev.id,
          subscription: { endpoint: dev.push_endpoint, keys: { p256dh: dev.push_p256dh!, auth: dev.push_auth! } },
          payload: { title: d.title, body: d.body, url: d.url, tag: d.tag, deliveryId: d.id, kind: d.kind },
          ttl: Math.max(1, Math.floor((d.expires_at - now) / 1000)),
          urgency: d.urgency === 'high' ? 'high' : 'normal',
          topic: d.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
        })
      }
      return out
    })
  }

  /** Records the push service's answer: retry transient failures, drop expired subscriptions. */
  /**
   * Records what the push service said about one send. `endpoint` is the
   * subscription the send went to: the send is awaited outside the engine, so
   * the device may have installed a new subscription meanwhile, and a 404/410
   * about the old one must not erase the new one or its queued messages
   * (review-01 F2). Without it (older callers) the device's current one is meant.
   */
  deliveryOutcome(id: string, status: PushOutcome, endpoint?: string): void {
    this.db.tx(() => {
      const d = one<DeliveryRow>(this.db, 'SELECT * FROM deliveries WHERE id = ?', id)
      if (!d || d.status !== 'queued') return
      const now = this.now()
      const attempts = d.attempts + 1
      if (status !== null && status >= 200 && status < 300) {
        this.db.run("UPDATE deliveries SET status = 'sent', attempts = ?, sent_at = ?, next_at = NULL, error = NULL WHERE id = ?", attempts, now, id)
      } else if (status === 404 || status === 410) {
        this.db.run("UPDATE deliveries SET status = 'gone', attempts = ?, next_at = NULL, error = ? WHERE id = ?", attempts, String(status), id)
        const current = one<{ push_endpoint: string | null }>(this.db, 'SELECT push_endpoint FROM devices WHERE id = ?', d.device_id)?.push_endpoint ?? null
        // Only the subscription that answered "gone" is dropped, with what was queued for it.
        if (current !== null && (endpoint === undefined || endpoint === current)) {
          this.db.run(
            "UPDATE devices SET push_endpoint = NULL, push_p256dh = NULL, push_auth = NULL, push_status = 'gone' WHERE id = ?",
            d.device_id,
          )
          this.db.run("UPDATE deliveries SET status = 'skipped', error = 'gone' WHERE device_id = ? AND status = 'queued'", d.device_id)
        }
      } else if (status === null || status === 429 || status >= 500) {
        const next = now + BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)]
        if (attempts > 6 || next >= d.expires_at)
          this.db.run("UPDATE deliveries SET status = 'expired', attempts = ?, next_at = NULL, error = ? WHERE id = ?", attempts, String(status ?? 'network'), id)
        else this.db.run('UPDATE deliveries SET attempts = ?, next_at = ?, error = ? WHERE id = ?', attempts, next, String(status ?? 'network'), id)
      } else {
        this.db.run("UPDATE deliveries SET status = 'failed', attempts = ?, next_at = NULL, error = ? WHERE id = ?", attempts, String(status), id)
      }
      this.bump()
    })
  }

  setSubscription(actor: Actor, sub: unknown): void {
    this.db.tx(() => {
      if (sub === null) {
        this.db.run("UPDATE devices SET push_endpoint = NULL, push_p256dh = NULL, push_auth = NULL, push_status = 'off' WHERE id = ?", actor.deviceId)
      } else {
        const s = validSubscription(sub)
        if (!s) throw new DomainError('subscriptionInvalid')
        // One subscription belongs to one device: a reused endpoint leaves the old profile.
        this.db.run(
          "UPDATE devices SET push_endpoint = NULL, push_p256dh = NULL, push_auth = NULL, push_status = 'off' WHERE push_endpoint = ? AND id <> ?",
          s.endpoint,
          actor.deviceId,
        )
        this.db.run("UPDATE devices SET push_endpoint = ?, push_p256dh = ?, push_auth = ?, push_status = 'on' WHERE id = ?", s.endpoint, s.keys.p256dh, s.keys.auth, actor.deviceId)
      }
      this.bump()
    })
  }

  /**
   * Technical confirmations from the child's device: the service worker got
   * the push ('received'), or the task screen is visible ('opened'). The
   * first instant per attempt is kept; late or out-of-order ones never undo it.
   */
  ack(actor: Actor, a: { deliveryId?: string; taskId?: string; attempt?: number; kind?: 'received' | 'opened' }): boolean {
    return this.db.tx(() => {
      const now = this.now()
      let changed = false
      if (typeof a.deliveryId === 'string') {
        const d = one<DeliveryRow>(this.db, 'SELECT * FROM deliveries WHERE id = ? AND device_id = ?', a.deliveryId, actor.deviceId)
        if (d) {
          this.db.run('UPDATE deliveries SET received_at = COALESCE(received_at, ?) WHERE id = ?', now, d.id)
          changed = true
          if (d.task_id && actor.role === 'child' && (d.kind === 'start' || d.kind === 'restarted')) {
            this.db.run('UPDATE tasks SET received_at = COALESCE(received_at, ?) WHERE id = ? AND attempt = ?', now, d.task_id, d.attempt)
            // The child's device got the task: the "no confirmation" and "cannot be alerted" notices are over.
            this.dismissNoticesFor(`${d.task_id}:${d.attempt}`)
          }
        }
      }
      if (typeof a.taskId === 'string' && actor.role === 'child') {
        const t = one<TaskRow>(this.db, 'SELECT * FROM tasks WHERE id = ? AND child_id = ?', a.taskId, actor.childId)
        if (t && t.attempt === a.attempt && (t.received_at === null || (a.kind === 'opened' && t.opened_at === null))) {
          this.db.run('UPDATE tasks SET received_at = COALESCE(received_at, ?) WHERE id = ?', now, t.id)
          if (a.kind === 'opened') this.db.run('UPDATE tasks SET opened_at = COALESCE(opened_at, ?) WHERE id = ?', now, t.id)
          this.dismissNoticesFor(`${t.id}:${t.attempt}`)
          changed = true
        }
      }
      if (changed) this.bump()
      return changed
    })
  }

  // ── Reads ─────────────────────────────────────────────────────────────────
  // The database keeps ids of the catalogue; each device reads them in its language.

  private langOf(actor: Actor): Lang {
    return this.device(actor.deviceId)?.lang ?? 'pt-PT'
  }

  private taskView(t: TaskRow, lang: Lang): TaskView {
    const sent = one<{ t: number | null }>(
      this.db,
      "SELECT MIN(sent_at) AS t FROM deliveries WHERE task_id = ? AND attempt = ? AND kind IN ('start', 'restarted') AND status = 'sent'",
      t.id,
      t.attempt,
    )?.t
    let run: TaskView['run'] = null
    if (t.run_id) {
      const r = one<{ id: string; name: string; steps: string }>(this.db, 'SELECT id, name, steps FROM runs WHERE id = ?', t.run_id)
      if (r) {
        const steps = JSON.parse(r.steps) as StepParams[]
        run = { id: r.id, name: ROUTINES.name(r.name, lang), step: (t.step_index ?? 0) + 1, steps: steps.length, icons: steps.map((x) => taskIcon(x.name)) }
      }
    }
    return {
      id: t.id,
      childId: t.child_id,
      name: TASKS.name(t.name, lang),
      icon: taskIcon(t.name),
      state: t.state,
      version: t.version,
      attempt: t.attempt,
      round: this.roundOf(t),
      durationMs: t.duration_ms,
      initialDurationMs: t.initial_duration_ms,
      value: t.value,
      segments: this.segments(t),
      startedAt: t.started_at,
      frozenMs: t.frozen_ms,
      frozenAt: t.frozen_at,
      declaration: this.currentDeclaration(t),
      receivedAt: t.received_at,
      openedAt: t.opened_at,
      noConfirmAt: t.noack_at,
      deadlineAt: t.deadline_at,
      deliveryPossible: this.deliveryPossible(t.child_id),
      pushAvailable: this.recipients('child', t.child_id).length > 0,
      pushSentAt: sent ?? null,
      run,
    }
  }

  private resultView(t: TaskRow, e: EvalRow, lang: Lang): ResultView {
    return {
      taskId: t.id,
      name: TASKS.name(t.name, lang),
      icon: taskIcon(t.name),
      decision: e.decision,
      points: e.points,
      note: NOTES.name(e.note, lang),
      activeMs: e.active_ms,
      durationMs: e.duration_ms,
      value: e.value,
      completedAt: e.completed_at,
      evaluatedAt: e.at,
      revision: e.revision,
    }
  }

  private scheduleView(s: ScheduleRow, lang: Lang): ScheduleView {
    const p = JSON.parse(s.payload) as StepParams | RoutinePayload
    const first = 'steps' in p ? p.steps[0] : p
    return {
      id: s.id,
      childId: s.child_id,
      kind: s.kind,
      name: ('steps' in p ? ROUTINES : TASKS).name(p.name, lang),
      localDate: s.local_date,
      localTime: s.local_time,
      zone: s.zone,
      dueAt: s.due_at,
      state: s.state,
      durationMs: first.durationMs,
      value: first.value,
      steps: 'steps' in p ? p.steps.length : 1,
    }
  }

  private childSummary(c: { id: string; nickname: string }, lang: Lang): ChildSummary {
    const active = one<TaskRow>(this.db, `SELECT * FROM tasks WHERE child_id = ? AND state IN ${OPEN}`, c.id)
    const ready = this.db.all<TaskRow>("SELECT * FROM tasks WHERE child_id = ? AND state = 'ready' ORDER BY created_at", c.id)
    const last = one<TaskRow>(
      this.db,
      "SELECT * FROM tasks WHERE child_id = ? AND state IN ('evaluated', 'cancelled') AND deleted_at IS NULL ORDER BY closed_at DESC LIMIT 1",
      c.id,
    )
    let lastResult: ResultView | null = null
    if (last && last.state === 'evaluated') lastResult = this.resultView(last, this.currentEval(last.id), lang)
    else if (last && last.state === 'cancelled')
      lastResult = {
        taskId: last.id,
        name: TASKS.name(last.name, lang),
        icon: taskIcon(last.name),
        decision: 'void',
        points: 0,
        note: '',
        activeMs: 0,
        durationMs: last.duration_ms,
        value: last.value,
        completedAt: last.closed_at ?? 0,
        evaluatedAt: last.closed_at ?? 0,
        revision: 0,
      }
    const next = one<ScheduleRow>(this.db, "SELECT * FROM schedules WHERE child_id = ? AND state = 'pending' ORDER BY due_at LIMIT 1", c.id)
    const guardian = c.nickname as GuardianId
    return {
      id: c.id,
      guardian,
      nickname: GUARDIANS[guardian].name,
      avatar: GUARDIANS[guardian].sign,
      balance: this.balance(c.id),
      active: active ? this.taskView(active, lang) : null,
      ready: ready.map((t) => this.taskView(t, lang)),
      lastResult,
      nextSchedule: next ? this.scheduleView(next, lang) : null,
      exchanges: this.db.all<{ id: string; points: number; minutes: number; at: number }>(
        'SELECT id, points, minutes, at FROM exchanges WHERE child_id = ? AND voided_at IS NULL AND at > ? ORDER BY at',
        c.id,
        this.now() - 48 * 3600_000,
      ),
    }
  }

  private deviceView(d: DeviceRow, current: string): DeviceView {
    return {
      id: d.id,
      role: d.role,
      childId: d.child_id,
      label: d.label,
      lang: d.lang,
      createdAt: d.created_at,
      confirmed: d.confirmed_at !== null,
      revoked: d.revoked_at !== null,
      lastSeenAt: d.last_seen_at,
      alerts: d.alerts === 1,
      push: d.push_endpoint ? 'on' : d.push_status === 'gone' ? 'gone' : 'off',
      soundTestedAt: d.sound_tested_at,
      online: this.online(d.id),
      current: d.id === current,
    }
  }

  /** What one device may see: the parent sees the family, a child only themself. */
  state(actor: Actor): StateView {
    if (actor.role === 'child') return this.childState(actor)
    return this.parentState(actor)
  }

  private parentState(actor: Actor): ParentState {
    const children = this.db.all<{ id: string; nickname: string }>('SELECT id, nickname FROM children WHERE archived_at IS NULL ORDER BY created_at')
    const now = this.now()
    const lang = this.langOf(actor)
    const settings = this.settings()
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, lang, { numeric: true })
    type Template = { id: string; name: string; duration_ms: number; value: number; version: number }
    const template = (t: Template): TemplateView => ({ id: t.id, name: TASKS.name(t.name, lang), icon: taskIcon(t.name), durationMs: t.duration_ms, value: t.value, version: t.version })
    const templates = this.db.all<Template>('SELECT * FROM templates WHERE archived_at IS NULL ORDER BY created_at, id')
    // Of each task set aside, the last one: a task in use is not also out of use.
    const known = new Set(templates.map((t) => t.name))
    const aside = this.db.all<Template>('SELECT * FROM templates WHERE archived_at IS NOT NULL ORDER BY archived_at DESC, created_at DESC').filter((t) => !known.has(t.name) && known.add(t.name))
    const routines = (where: string) =>
      this.db
        .all<{ id: string; name: string; steps: string; version: number; starter: string | null }>(`SELECT * FROM routines WHERE ${where}`)
        .map((r): RoutineView => {
          const steps = JSON.parse(r.steps) as StepParams[]
          return {
            id: r.id,
            name: ROUTINES.name(r.name, lang),
            steps: steps.map((x) => ({ ...x, name: TASKS.name(x.name, lang), icon: taskIcon(x.name) })),
            version: r.version,
            starter: r.starter,
            changed: r.starter !== null && isChanged(r.starter, r.name, steps),
          }
        })
        .sort(byName)
    return {
      role: 'parent',
      terms: this.termsToRead(lang),
      version: this.version(),
      serverNow: now,
      deviceId: actor.deviceId,
      settings: { ...settings, shelf: { ...settings.shelf, groups: settings.shelf.groups.map((g) => ({ ...g, name: SHELF_GROUPS.name(g.name, lang) })) } },
      children: children.map((c) => this.childSummary(c, lang)),
      schedules: this.db
        .all<ScheduleRow>("SELECT * FROM schedules WHERE state IN ('pending', 'conflict', 'missed') ORDER BY due_at LIMIT 100")
        .map((s) => this.scheduleView(s, lang)),
      templates: templates.map(template).sort(byName),
      routines: routines('archived_at IS NULL ORDER BY created_at, id'),
      unused: {
        templates: aside.map(template),
        routines: routines(`archived_at IS NOT NULL ORDER BY starter IS NULL, archived_at DESC LIMIT ${LIMITS.routines}`),
      },
      devices: this.db.all<DeviceRow>('SELECT * FROM devices WHERE revoked_at IS NULL ORDER BY created_at').map((d) => this.deviceView(d, actor.deviceId)),
      notices: this.db
        .all<{ id: string; kind: string; child_id: string | null; task_id: string | null; params: string; at: number }>(
          'SELECT * FROM notices WHERE dismissed_at IS NULL ORDER BY at DESC LIMIT 30',
        )
        .map((n): NoticeView => ({ id: n.id, kind: n.kind, childId: n.child_id, taskId: n.task_id, params: JSON.parse(n.params), at: n.at })),
      invites: this.db
        .all<{ id: string; child_id: string; expires_at: number }>(
          'SELECT id, child_id, expires_at FROM invites WHERE consumed_at IS NULL AND cancelled_at IS NULL AND expires_at > ?',
          now,
        )
        .map((i) => ({ id: i.id, childId: i.child_id, expiresAt: i.expires_at })),
    }
  }

  private childState(actor: Actor): ChildState {
    const d = this.device(actor.deviceId)!
    const s = this.settings()
    const pending = d.confirmed_at === null
    const c = pending ? null : one<{ id: string; nickname: string }>(this.db, 'SELECT id, nickname FROM children WHERE id = ?', actor.childId)
    return {
      role: 'child',
      version: this.version(),
      serverNow: this.now(),
      deviceId: d.id,
      pending,
      settings: { zone: s.zone, warn120: s.warn120, warn30: s.warn30, exchange: s.exchange },
      child: c ? this.childSummary(c, d.lang) : null,
      device: this.deviceView(d, d.id),
    }
  }

  private visibleChild(actor: Actor, childId: string): string {
    if (actor.role === 'child' && actor.childId !== childId) throw new DomainError('notFound')
    return this.child(childId).id
  }

  ledger(actor: Actor, childId: string, before: number | null, limit = 50): LedgerPage {
    const id = this.visibleChild(actor, childId)
    const n = Math.min(Math.max(limit, 1), 200)
    const lang = this.langOf(actor)
    const rows = this.db.all<{
      seq: number
      at: number
      kind: LedgerRow['kind']
      origin: string
      label: string
      delta: number
      balance_after: number
      note: string
      period_id: string
    }>('SELECT * FROM movements WHERE child_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?', id, before ?? Number.MAX_SAFE_INTEGER, n)
    const voided = new Set(this.db.all<{ origin: string }>("SELECT DISTINCT origin FROM movements WHERE child_id = ? AND kind = 'void'", id).map((r) => r.origin))
    // Notes can be edited after the movement was written: show the current one.
    const current = new Map<string, { note: string; value: number | null; revision: number | null }>()
    for (const a of this.db.all<{ id: string; delta: number; note: string; revision: number }>('SELECT id, delta, note, revision FROM adjustments WHERE child_id = ?', id))
      current.set(`adj:${a.id}`, { note: a.note, value: a.delta, revision: a.revision })
    for (const e of this.db.all<{ task_id: string; note: string }>(
      `SELECT e.task_id, e.note FROM evaluations e JOIN tasks t ON t.id = e.task_id
       WHERE t.child_id = ? AND e.revision = (SELECT MAX(revision) FROM evaluations WHERE task_id = e.task_id)`,
      id,
    ))
      current.set(`task:${e.task_id}`, { note: e.note, value: null, revision: null })
    const minutes = new Map(this.db.all<{ id: string; minutes: number }>('SELECT id, minutes FROM exchanges WHERE child_id = ?', id).map((x) => [`exchange:${x.id}`, x.minutes]))
    return {
      childId: id,
      rows: rows.map((r) => ({
        seq: r.seq,
        at: r.at,
        kind: r.kind === 'manual' && r.origin.startsWith('exchange:') ? 'exchange' : r.kind,
        origin: r.origin,
        label: /^(close:)?task:/.test(r.origin) ? TASKS.name(r.label, lang) : r.label,
        delta: r.delta,
        balanceAfter: r.balance_after,
        // The entry's current note (notes can be edited later); a deletion line has none.
        note: r.kind === 'void' ? '' : NOTES.name(current.get(r.origin.replace(/^close:/, ''))?.note ?? r.note, lang),
        voided: voided.has(r.origin) || voided.has(r.origin.replace(/^close:/, '')),
        periodId: r.period_id,
        currentValue: current.get(r.origin)?.value ?? null,
        currentRevision: current.get(r.origin)?.revision ?? null,
        minutes: minutes.get(r.origin.replace(/^close:/, '')) ?? null,
      })),
      next: rows.length === n ? rows[rows.length - 1].seq : null,
    }
  }

  taskDetail(actor: Actor, taskId: string): TaskDetail {
    const t = this.task(taskId)
    this.visibleChild(actor, t.child_id)
    const lang = this.langOf(actor)
    return {
      task: this.taskView(t, lang),
      segments: this.db
        .all<{ attempt: number; start_at: number; end_at: number | null; end_cause: string | null }>(
          'SELECT * FROM segments WHERE task_id = ? ORDER BY attempt, start_at',
          t.id,
        )
        .map((s) => ({ attempt: s.attempt, start: s.start_at, end: s.end_at, cause: s.end_cause })),
      declarations: this.db
        .all<{ id: string; attempt: number; tap_at: number; received_at: number; confidence: 'confirmed' | 'uncertain'; estimate_ms: number | null; receipt_ms: number | null; status: string }>(
          'SELECT * FROM declarations WHERE task_id = ? ORDER BY received_at',
          t.id,
        )
        .map((d) => ({
          id: d.id,
          attempt: d.attempt,
          tapAt: d.tap_at,
          receivedAt: d.received_at,
          confidence: d.confidence,
          estimateMs: d.estimate_ms ?? 0,
          receiptMs: d.receipt_ms ?? 0,
          status: d.status,
        })),
      evaluations: this.db
        .all<EvalRow>('SELECT * FROM evaluations WHERE task_id = ? ORDER BY revision', t.id)
        .map((e) => ({ ...this.resultView(t, e, lang), proposal: e.proposal, timeBasis: e.time_basis, reason: e.reason && NOTES.name(e.reason, lang) })),
      deleted: t.deleted_at !== null,
    }
  }

  /** History of closed tasks, newest first (the extract shows points; this shows tasks). */
  history(actor: Actor, childId: string, limit = 50): ResultView[] {
    const id = this.visibleChild(actor, childId)
    const rows = this.db.all<TaskRow>(
      "SELECT * FROM tasks WHERE child_id = ? AND state IN ('evaluated', 'cancelled') AND deleted_at IS NULL ORDER BY closed_at DESC LIMIT ?",
      id,
      Math.min(Math.max(limit, 1), 200),
    )
    const lang = this.langOf(actor)
    return rows.map((t) =>
      t.state === 'evaluated'
        ? this.resultView(t, this.currentEval(t.id), lang)
        : {
            taskId: t.id,
            name: TASKS.name(t.name, lang),
            icon: taskIcon(t.name),
            decision: 'void' as const,
            points: 0,
            note: '',
            activeMs: 0,
            durationMs: t.duration_ms,
            value: t.value,
            completedAt: t.closed_at ?? 0,
            evaluatedAt: t.closed_at ?? 0,
            revision: 0,
          },
    )
  }

  stats(actor: Actor, childId: string, from: string, to: string): StatsResponse {
    const id = this.visibleChild(actor, childId)
    if (!parseDate(from) || !parseDate(to) || from > to) throw new DomainError('badRequest')
    const zone = this.settings().zone
    const rows = this.db.all<{ id: string; template_id: string | null; name: string; decision: string; active_ms: number; duration_ms: number; completed_at: number }>(
      `SELECT t.id, t.template_id, t.name, e.decision, e.active_ms, e.duration_ms, e.completed_at FROM tasks t
       JOIN evaluations e ON e.task_id = t.id AND e.revision = (SELECT MAX(revision) FROM evaluations WHERE task_id = t.id)
       WHERE t.child_id = ? AND t.state = 'evaluated' AND t.deleted_at IS NULL AND e.decision <> 'void'`,
      id,
    )
    const lang = this.langOf(actor)
    const results: ResultRow[] = rows.map((r) => ({
      taskId: r.id,
      key: r.template_id ?? `name:${r.name}`,
      name: TASKS.name(r.name, lang),
      completedAt: r.completed_at,
      activeMs: r.active_ms,
      durationMs: r.duration_ms,
      decision: r.decision as Decision,
    }))
    const pending = this.db.all<{ frozen_at: number }>("SELECT frozen_at FROM tasks WHERE child_id = ? AND state = 'awaiting'", id).map((r) => r.frozen_at)
    const ledger = this.db.all<{ at: number; balance_after: number }>('SELECT at, balance_after FROM movements WHERE child_id = ? ORDER BY seq', id).map((m) => ({ at: m.at, balanceAfter: m.balance_after }))
    return { childId: id, from, to, stats: computeStats(results, pending, ledger, zone, from, to) }
  }

  /** Today in the family zone, for default report ranges. */
  today(): string {
    return localDate(this.now(), this.settings().zone)
  }

  localTimeOf(instant: number): string {
    return localTime(instant, this.settings().zone)
  }

  // ── Invitations ───────────────────────────────────────────────────────────

  private createInvite(childId: string): Record<string, unknown> {
    this.child(childId)
    const now = this.now()
    this.db.run('UPDATE invites SET cancelled_at = ? WHERE child_id = ? AND consumed_at IS NULL AND cancelled_at IS NULL', now, childId)
    const bytes = randomBytes(CODE_LENGTH)
    let code = ''
    for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length]
    const id = this.newId()
    this.db.run('INSERT INTO invites (id, child_id, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)', id, childId, sha256(code), now, now + INVITE_MS)
    return { inviteId: id, code, expiresAt: now + INVITE_MS }
  }

  // ── Integrity, backup and restore ─────────────────────────────────────────

  /** Checks that each stored balance equals the sum of the movements up to it. */
  verifyLedger(): { childId: string; ok: boolean; firstBad: number | null }[] {
    return this.db.all<{ id: string }>('SELECT id FROM children').map((c) => {
      let sum = 0
      let firstBad: number | null = null
      let expectSeq = 1
      for (const m of this.db.all<{ seq: number; delta: number; balance_after: number }>('SELECT seq, delta, balance_after FROM movements WHERE child_id = ? ORDER BY seq', c.id)) {
        sum += m.delta
        if ((m.balance_after !== sum || m.seq !== expectSeq) && firstBad === null) firstBad = m.seq
        expectSeq++
      }
      return { childId: c.id, ok: firstBad === null, firstBad }
    })
  }

  /**
   * Cross-checks of a restored copy: every reviewed task has its current review
   * and exactly its points in the ledger (zero once deleted), and every ledger
   * line belongs to an entry of the same child. A copy with a line or a review
   * missing would otherwise restore a wrong balance or an unreadable task.
   */
  private restoredConsistent(): boolean {
    const missingReview = one<{ n: number }>(
      this.db,
      "SELECT COUNT(*) AS n FROM tasks t WHERE t.state = 'evaluated' AND NOT EXISTS (SELECT 1 FROM evaluations e WHERE e.task_id = t.id)",
    )!.n
    if (missingReview > 0) return false
    const reviews = this.db.all<{ id: string; points: number }>(
      `SELECT t.id, e.points FROM tasks t JOIN evaluations e ON e.task_id = t.id
       AND e.revision = (SELECT MAX(revision) FROM evaluations WHERE task_id = t.id) WHERE t.state = 'evaluated'`,
    )
    for (const r of reviews) if (this.net(`task:${r.id}`) !== r.points) return false
    const owner = (origin: string): string | null => {
      const [kind, id] = [origin.slice(0, origin.indexOf(':')), origin.slice(origin.indexOf(':') + 1)]
      if (kind === 'adj') return one<{ c: string }>(this.db, 'SELECT child_id AS c FROM adjustments WHERE id = ?', id)?.c ?? null
      if (kind === 'exchange') return one<{ c: string }>(this.db, 'SELECT child_id AS c FROM exchanges WHERE id = ?', id)?.c ?? null
      if (kind === 'task') return one<{ c: string }>(this.db, "SELECT child_id AS c FROM tasks WHERE id = ? AND state = 'evaluated'", id)?.c ?? null
      if (kind === 'reset') return one<{ c: string }>(this.db, 'SELECT child_id AS c FROM periods WHERE id = ?', id)?.c ?? null
      if (kind === 'close') return owner(id)
      return null
    }
    for (const m of this.db.all<{ origin: string; child_id: string }>('SELECT DISTINCT origin, child_id FROM movements'))
      if (owner(m.origin) !== m.child_id) return false
    // Every entry has its first line, even when it is worth zero (a neutral review).
    const firstLines = (sql: string) => one<{ n: number }>(this.db, sql)!.n
    if (firstLines("SELECT COUNT(*) AS n FROM tasks t WHERE t.state = 'evaluated' AND (SELECT COUNT(*) FROM movements m WHERE m.origin = 'task:' || t.id AND m.kind = 'task') <> 1") > 0)
      return false
    if (firstLines("SELECT COUNT(*) AS n FROM adjustments a WHERE (SELECT COUNT(*) FROM movements m WHERE m.origin = 'adj:' || a.id AND m.kind IN ('opening', 'manual')) <> 1") > 0)
      return false
    if (firstLines("SELECT COUNT(*) AS n FROM exchanges x WHERE (SELECT COUNT(*) FROM movements m WHERE m.origin = 'exchange:' || x.id AND m.kind = 'manual') <> 1") > 0) return false
    for (const x of this.db.all<{ id: string; points: number; voided_at: number | null }>('SELECT id, points, voided_at FROM exchanges'))
      if (this.net(`exchange:${x.id}`) + (x.voided_at === null ? x.points : 0) !== 0) return false
    // Periods: per child, one open period (the latest), the earlier ones closed, and
    // every period after the first opened by exactly one reset line of its own
    // (even worth zero). The reset value is not compared with today's base, which
    // the parent may have changed since.
    for (const c of this.db.all<{ id: string }>('SELECT id FROM children')) {
      const periods = this.db.all<{ id: string; closed_at: number | null }>('SELECT id, closed_at FROM periods WHERE child_id = ? ORDER BY start_at', c.id)
      if (periods.length === 0) return false
      for (const [i, p] of periods.entries()) {
        const last = i === periods.length - 1
        if ((p.closed_at === null) !== last) return false
        const resets = one<{ n: number }>(
          this.db,
          "SELECT COUNT(*) AS n FROM movements WHERE child_id = ? AND kind = 'reset' AND origin = ? AND period_id = ?",
          c.id,
          `reset:${p.id}`,
          p.id,
        )!.n
        if (resets !== (i === 0 ? 0 : 1)) return false
      }
    }
    if (firstLines("SELECT COUNT(*) AS n FROM movements m WHERE m.kind = 'reset' AND NOT EXISTS (SELECT 1 FROM periods p WHERE 'reset:' || p.id = m.origin AND p.id = m.period_id)") > 0)
      return false
    // A correction written into a period after it closed comes with its compensation
    // (same child, period and revision, opposite value), and the other way round.
    // "After it closed" is decided by ledger order (seq), which settles equal times:
    // the line comes after the reset that opened the next period.
    const unpaired = firstLines(
      `SELECT COUNT(*) AS n FROM movements m JOIN periods p ON p.id = m.period_id
       WHERE m.kind IN ('correction', 'void') AND p.closed_at IS NOT NULL
       AND m.seq > (SELECT r.seq FROM movements r JOIN periods nx ON r.origin = 'reset:' || nx.id
                    WHERE nx.child_id = p.child_id AND nx.start_at > p.start_at AND r.child_id = p.child_id
                    ORDER BY nx.start_at LIMIT 1)
       AND NOT EXISTS (SELECT 1 FROM movements c WHERE c.kind = 'compensation' AND c.origin = 'close:' || m.origin
                       AND c.rev = m.rev AND c.child_id = m.child_id AND c.period_id = m.period_id AND c.delta = -m.delta)`,
    )
    const orphan = firstLines(
      `SELECT COUNT(*) AS n FROM movements c WHERE c.kind = 'compensation'
       AND NOT EXISTS (SELECT 1 FROM movements m WHERE m.kind IN ('correction', 'void') AND 'close:' || m.origin = c.origin
                       AND m.rev = c.rev AND m.child_id = c.child_id AND m.period_id = c.period_id AND m.delta = -c.delta)`,
    )
    return unpaired === 0 && orphan === 0
  }

  static readonly EXPORT_TABLES = [
    'children',
    'templates',
    'routines',
    'runs',
    'schedules',
    'tasks',
    'segments',
    'declarations',
    'evaluations',
    'adjustments',
    'exchanges',
    'periods',
    'movements',
    'jobs',
    'notices',
  ]

  /**
   * A private copy of the family's data, without sessions, devices, push
   * subscriptions, invitations or command keys.
   */
  exportData(): { format: 'xkytick-export'; schema: number; exportedAt: number; settings: Settings; tables: Record<string, Record<string, SqlValue>[]> } {
    const tables: Record<string, Record<string, SqlValue>[]> = {}
    for (const t of Engine.EXPORT_TABLES) tables[t] = this.db.all(`SELECT * FROM ${t}`)
    return { format: 'xkytick-export', schema: Number(this.meta('schema')), exportedAt: this.now(), settings: this.settings(), tables }
  }

  /** Restores an export into an empty family. No device or session comes back. */
  importData(data: ReturnType<Engine['exportData']>): void {
    if (!data || typeof data !== 'object' || data.format !== 'xkytick-export' || typeof data.tables !== 'object' || data.tables === null) throw new DomainError('importInvalid')
    // An export from a newer schema cannot be read safely by this version.
    if (typeof data.schema === 'number' && data.schema > Number(this.meta('schema'))) throw new DomainError('importNewer')
    if (this.hosted() && Object.values(data.tables).reduce((n, rows) => n + (Array.isArray(rows) ? rows.length : 0), 0) > HOSTED_IMPORT_ROWS) throw new DomainError('tooLarge')
    this.db.tx(() => {
      const existing = one<{ n: number }>(this.db, 'SELECT COUNT(*) AS n FROM children')!.n
      if (existing > 0) throw new DomainError('notEmpty')
      this.setMeta('settings', JSON.stringify(cleanSettings(data.settings)))
      try {
        for (const t of Engine.EXPORT_TABLES) {
          // An export always carries every table, even empty: a missing one means a damaged copy.
          // Copies made before exchanges existed (schema 1) do not have theirs.
          const rows = t === 'exchanges' && data.schema === 1 ? (data.tables[t] ?? []) : data.tables[t]
          if (!Array.isArray(rows)) throw new DomainError('importInvalid', { table: t })
          for (const row of rows) {
            const cols = Object.keys(row)
            if (!cols.length || !cols.every((c) => /^[a-z_]+$/.test(c))) throw new DomainError('importInvalid')
            // Texts people read are converted below; everything else is an id, a code or a date.
            if (cols.some((c) => typeof row[c] === 'string' && !READ_TEXTS.has(c) && !/^[\w:./+\-[\]",]{0,400}$/.test(row[c] as string))) throw new DomainError('importInvalid')
            this.db.run(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c]))
          }
        }
        convertTexts(this.db)
        if (typeof data.schema === 'number' && data.schema >= 5) {
          const seen = new Set<string>()
          for (const r of this.db.all<{ id: string; starter: string }>('SELECT id, starter FROM routines WHERE starter IS NOT NULL ORDER BY archived_at IS NOT NULL')) {
            if (!appRoutine(r.starter) || seen.has(r.starter)) this.db.run('UPDATE routines SET starter = NULL WHERE id = ?', r.id)
            seen.add(r.starter)
          }
        } else {
          this.db.run('UPDATE routines SET starter = NULL')
          markAppRoutines(this.db)
        }
      } catch (e) {
        if (e instanceof DomainError) throw e
        throw new DomainError('importInvalid') // unknown column, broken reference, wrong type
      }
      // Integrity, or nothing is restored: every balance equals the sum of its movements,
      // every profile has its opening entry, and every adjustment is fully in the ledger.
      if (this.verifyLedger().some((r) => !r.ok)) throw new DomainError('importInvalid')
      const noOpening = one<{ n: number }>(
        this.db,
        "SELECT COUNT(*) AS n FROM children c WHERE NOT EXISTS (SELECT 1 FROM movements m WHERE m.child_id = c.id AND m.kind = 'opening')",
      )!.n
      if (noOpening > 0) throw new DomainError('importInvalid')
      for (const a of this.db.all<{ id: string; delta: number; voided_at: number | null }>('SELECT id, delta, voided_at FROM adjustments'))
        if (this.net(`adj:${a.id}`) !== (a.voided_at === null ? a.delta : 0)) throw new DomainError('importInvalid')
      if (!this.restoredConsistent()) throw new DomainError('importInvalid')
      this.bump()
    })
  }
}
