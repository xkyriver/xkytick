// Wire types shared by the PWA, the Worker and the family object. The client
// never sends a balance or a final time: it sends commands and reads views.

import type { Segment, Decision } from '../domain/scoring'
import type { ResetMode } from '../domain/calendar'
import type { GuardianId } from './guardians'
import type { Stats } from '../domain/stats'

export type { Segment, Decision, ResetMode, Stats }

export type Role = 'parent' | 'child'
export type Lang = 'pt-PT' | 'en-US'
export const LANGS: Lang[] = ['pt-PT', 'en-US']
export type TaskState = 'ready' | 'running' | 'paused' | 'awaiting' | 'evaluated' | 'cancelled'

export interface WireError {
  code: string
  params?: Record<string, string | number | number[]>
}

export interface StepParams {
  /** An entry of the catalogue: sent as its id, read in the device's language. */
  name: string
  /** Comes from the catalogue: views fill it in, commands leave it out. */
  icon?: string
  durationMs: number
  value: number
  templateId?: string | null
}

export interface DeclarationView {
  id: string
  tapAt: number
  receivedAt: number
  confidence: 'confirmed' | 'uncertain'
  /** Active time at the estimated tap. */
  estimateMs: number
  /** Active time when the server received it. */
  receiptMs: number
}

export interface TaskView {
  id: string
  childId: string
  name: string
  icon: string
  state: TaskState
  version: number
  attempt: number
  /**
   * Rounds of the current attempt: 0 at the start, +1 each time the parent sends
   * the task back. A tap made in an earlier round is not used (07.2).
   */
  round: number
  durationMs: number
  initialDurationMs: number
  value: number
  /** Segments of the current attempt, for the local clock. */
  segments: Segment[]
  startedAt: number | null
  frozenMs: number | null
  frozenAt: number | null
  declaration: DeclarationView | null
  receivedAt: number | null
  openedAt: number | null
  noConfirmAt: number | null
  deadlineAt: number | null
  /** Whether any child device can get alerts (push or open app). */
  deliveryPossible: boolean
  /** The child has at least one device with Web Push on. */
  pushAvailable: boolean
  pushSentAt: number | null
  /** `icons`: one per step, so the child can see the whole routine. */
  run: { id: string; name: string; step: number; steps: number; icons: string[] } | null
}

export interface ResultView {
  taskId: string
  name: string
  icon: string
  decision: Decision | 'void'
  points: number
  note: string
  activeMs: number
  durationMs: number
  value: number
  completedAt: number
  evaluatedAt: number
  revision: number
}

export interface ScheduleView {
  id: string
  childId: string
  kind: 'task' | 'routine'
  name: string
  localDate: string
  localTime: string
  zone: string
  dueAt: number
  state: 'pending' | 'started' | 'conflict' | 'missed' | 'cancelled'
  durationMs: number
  value: number
  steps: number
}

export interface ChildSummary {
  id: string
  guardian: GuardianId
  /** The guardian's name and sign, ready to show. */
  nickname: string
  avatar: string
  balance: number
  active: TaskView | null
  ready: TaskView[]
  lastResult: ResultView | null
  nextSchedule: ScheduleView | null
  /** Exchanges of the last two days still in force; the screen picks today's. */
  exchanges: ExchangeView[]
}

export interface TemplateView {
  id: string
  name: string
  icon: string
  durationMs: number
  value: number
  version: number
}

export interface RoutineView {
  id: string
  name: string
  steps: StepParams[]
  version: number
  /** Which of the app's routines it is (starters.ts); null when the parent made it. */
  starter: string | null
  /** An app routine the parent has changed. */
  changed: boolean
}

export interface DeviceView {
  id: string
  role: Role
  childId: string | null
  label: string
  lang: Lang
  createdAt: number
  confirmed: boolean
  revoked: boolean
  lastSeenAt: number | null
  alerts: boolean
  push: 'on' | 'off' | 'gone'
  soundTestedAt: number | null
  online: boolean
  current: boolean
}

export interface NoticeView {
  id: string
  kind: string
  childId: string | null
  taskId: string | null
  params: Record<string, string | number>
  at: number
}

export interface Policy {
  mode: ResetMode
  base: number
  weekStart: number
}

/** Exchanging points for time: who decides is the child, within the parent's rules. */
export interface ExchangeRules {
  enabled: boolean
  minutesPerPoint: number
  /** Days of the week on which the child may exchange, 1 = Monday … 7 = Sunday. */
  days: number[]
}

export interface ExchangeView {
  id: string
  points: number
  minutes: number
  at: number
}

/** The parent's order and groups for saved tasks and routines (`task:<id>`, `routine:<id>`); see shelf.ts. */
export interface Shelf {
  /** Raised on every change: a change made over an older one is refused. */
  rev: number
  loose: string[]
  groups: { id: string; name: string; items: string[] }[]
}

export interface Settings {
  zone: string
  warn120: boolean
  warn30: boolean
  policy: Policy
  exchange: ExchangeRules
  shelf: Shelf
}

export interface InviteView {
  id: string
  childId: string
  expiresAt: number
}

export interface ParentState {
  role: 'parent'
  /** A change to the terms or the privacy policy this family has not read yet, and the day it applies. */
  terms: { version: string; text: string } | null
  version: number
  serverNow: number
  deviceId: string
  settings: Settings
  children: ChildSummary[]
  schedules: ScheduleView[]
  templates: TemplateView[]
  routines: RoutineView[]
  /** Set aside, with the family's own changes. What was never used is only in the catalogue. */
  unused: { templates: TemplateView[]; routines: RoutineView[] }
  devices: DeviceView[]
  notices: NoticeView[]
  invites: InviteView[]
}

export interface ChildState {
  role: 'child'
  version: number
  serverNow: number
  deviceId: string
  pending: boolean
  settings: Pick<Settings, 'zone' | 'warn120' | 'warn30' | 'exchange'>
  child: ChildSummary | null
  device: DeviceView | null
}

export type StateView = ParentState | ChildState

export interface LedgerRow {
  seq: number
  at: number
  kind: 'opening' | 'manual' | 'task' | 'correction' | 'void' | 'reset' | 'compensation' | 'exchange'
  origin: string
  label: string
  delta: number
  balanceAfter: number
  /** Current note of the review or adjustment this line belongs to (it can be edited later). */
  note: string
  /** The entry this line belongs to was later voided. */
  voided: boolean
  periodId: string
  /** For adjustments: the entry's current total, which is what an edit replaces. */
  currentValue: number | null
  /** For adjustments: the revision a correction must state (see `entryChanged`). */
  currentRevision: number | null
  /** For exchanges: the time the points were worth. */
  minutes: number | null
}

export interface LedgerPage {
  childId: string
  rows: LedgerRow[]
  /** Pass as `before` to read older lines; null at the start. */
  next: number | null
}

export interface TaskDetail {
  task: TaskView
  segments: { attempt: number; start: number; end: number | null; cause: string | null }[]
  declarations: (DeclarationView & { attempt: number; status: string })[]
  evaluations: (ResultView & { proposal: number; timeBasis: string | null; reason: string | null })[]
  deleted: boolean
}

export interface StatsResponse {
  childId: string
  from: string
  to: string
  stats: Stats
}

// Names, notes and reasons are ids of the catalogue ('' for no note); any other text is refused.
export type Command =
  // Family and children
  | { type: 'createChild'; guardian: GuardianId; opening: number }
  | { type: 'updateChild'; childId: string; guardian: GuardianId }
  /** For good: the profile and everything about it, history and devices included. */
  | { type: 'eraseChild'; childId: string }
  /** The parent read what changes in the terms or the privacy policy. */
  | { type: 'seenTerms'; version: string }
  | { type: 'setSettings'; zone?: string; warn120?: boolean; warn30?: boolean }
  | { type: 'setPolicy'; mode: ResetMode; base: number; weekStart?: number }
  | { type: 'resetNow'; childId: string }
  | ({ type: 'setExchange' } & ExchangeRules)
  // Library
  | { type: 'saveTemplate'; id?: string; name: string; durationMs: number; value: number }
  | { type: 'archiveTemplate'; id: string }
  | { type: 'saveRoutine'; id?: string; name: string; steps: StepParams[] }
  | { type: 'archiveRoutine'; id: string }
  // Back from «Not in use»: a task by its catalogue id, a routine by its id or by the app's (`starter`).
  | { type: 'useTemplate'; name: string }
  | { type: 'useRoutine'; id?: string; starter?: string }
  | { type: 'resetRoutine'; id: string }
  // Only a routine the parent made; for good.
  | { type: 'deleteRoutine'; id: string }
  // `rev` is the one the parent saw; another one refuses with `shelfChanged`.
  | ({ type: 'setShelf' } & Shelf)
  // Starting
  | { type: 'startTask'; childId: string; task: StepParams; saveTemplate?: boolean; updateTemplate?: boolean }
  | { type: 'startRoutine'; childId: string; routineId: string }
  | { type: 'startReady'; taskId: string }
  | { type: 'endRoutine'; runId: string }
  | { type: 'schedule'; childId: string; kind: 'task' | 'routine'; task?: StepParams; routineId?: string; date: string; time: string; choice?: number; saveTemplate?: boolean; updateTemplate?: boolean }
  | { type: 'reschedule'; scheduleId: string; date: string; time: string; choice?: number }
  | { type: 'cancelSchedule'; scheduleId: string }
  | { type: 'startScheduleNow'; scheduleId: string }
  // Running task (version = the task version the parent saw)
  | { type: 'pause'; taskId: string; version: number }
  | { type: 'resume'; taskId: string; version: number }
  | { type: 'changeDuration'; taskId: string; version: number; durationMs: number }
  | { type: 'restart'; taskId: string; version: number }
  | { type: 'cancel'; taskId: string; version: number }
  | { type: 'returnTask'; taskId: string; version: number }
  // `expectedPoints` is the amount the parent saw and confirmed: a condition, never the award.
  // The server computes the points; another value refuses with `pointsChanged`.
  | { type: 'evaluate'; taskId: string; version: number; decision: Decision; expectedPoints: number; note?: string; timeBasis?: 'estimate' | 'receipt'; next?: boolean }
  // After the decision. `childId` is the profile on screen (another one refuses with `wrongChild`);
  // `version` (task) or `revision` (adjustment) is the one the parent saw; any later change,
  // a note edit included, refuses with `entryChanged`.
  | { type: 'reviseEvaluation'; childId: string; taskId: string; version: number; decision: Decision; note?: string; reason?: string }
  | { type: 'editNote'; childId: string; taskId: string; version: number; note: string }
  | { type: 'voidEvaluation'; childId: string; taskId: string; version: number; reason?: string }
  | { type: 'adjust'; childId: string; delta: number; note: string }
  | { type: 'editAdjustment'; childId: string; adjustmentId: string; revision: number; delta: number; note: string }
  | { type: 'voidAdjustment'; childId: string; adjustmentId: string; revision: number }
  | { type: 'voidExchange'; childId: string; exchangeId: string }
  // Devices
  | { type: 'createInvite'; childId: string }
  | { type: 'cancelInvite'; inviteId: string }
  | { type: 'confirmDevice'; deviceId: string }
  | { type: 'revokeDevice'; deviceId: string }
  | { type: 'setDeviceAlerts'; deviceId: string; alerts: boolean }
  | { type: 'dismissNotice'; noticeId: string }
  // Any device, about itself
  | { type: 'setLang'; lang: Lang }
  | { type: 'testPush' }
  | { type: 'soundTested' }
  // Child
  // `round` is the task's round on the child's screen at the tap (absent in taps stored by older apps).
  // `minutesPerPoint` is the rate on the child's screen: a condition (another one refuses with `exchangeChanged`).
  | { type: 'exchange'; points: number; minutesPerPoint: number }
  | { type: 'declare'; taskId: string; attempt: number; declarationId: string; tapAt: number; delayMs: number | null; round?: number }

export interface CommandRequest {
  key: string
  cmd: Command
}

export type CommandResult = { ok: Record<string, unknown> | null; version: number } | { error: WireError; version: number }

export interface PushSubscriptionJSON {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface MeResponse {
  role: Role | null
  pending?: boolean
  dev?: boolean
  vapidPublicKey?: string
  /** Parent of the installation's own family: decides whether other families may register. */
  owner?: boolean
  /** The family registered by itself, so its account can be erased from the app. */
  hosted?: boolean
  /** For the parent: names this family when asking for its data to be recovered. It opens nothing. */
  family?: string
  /** Signed in with Google without a family yet: the terms come next. */
  signup?: boolean
  /** No session: whether a new family can register now. */
  open?: boolean
}
