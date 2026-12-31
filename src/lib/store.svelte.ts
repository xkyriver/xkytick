// The app's view of the family: one StateView from the server, refreshed when
// the live socket announces a new version, when the app comes back to the
// foreground, and every 30 s while visible if the socket is down. The client
// never computes a balance; it only displays what the server sent.

import { ApiError, get, post } from './api'
import { invalidate } from './clock.svelte'
import type { MeResponse, StateView } from './protocol'
import { setLang, t } from './i18n/index.svelte'
import { checkUpdate } from './update.svelte'
import { flushTaps, isTransient, pendingTaps } from './taps'

export const app = $state<{
  me: MeResponse | null
  state: StateView | null
  booted: boolean
  /** The first read of the session failed for a temporary reason: retrying. */
  bootRetry: boolean
  online: boolean
  live: boolean
  error: string | null
}>({ me: null, state: null, booted: false, bootRetry: false, online: true, live: false, error: null })

let socket: WebSocket | null = null
let retry = 0
let pollTimer: ReturnType<typeof setInterval> | null = null
let refreshing: Promise<void> | null = null
const acked = new Set<string>()

/**
 * Reads who this device is. 'unknown' means the server could not be reached
 * (no network, 5xx): that is not the same as having no session, so the caller
 * keeps what it knew and tries again instead of showing the sign-in screen
 * (review-01 F1). Any other answer is definitive.
 */
export async function loadMe(): Promise<'known' | 'unknown'> {
  try {
    app.me = await get<MeResponse>('/api/me')
    app.online = true
    return 'known'
  } catch (e) {
    app.online = !(e instanceof ApiError && e.code === 'offline')
    if (!(e instanceof ApiError && e.code === 'signedOut') && isTransient(e)) return 'unknown'
    app.me = app.me ?? { role: null }
    return 'known'
  }
}

/** Latest version announced by the live socket; a read behind it is repeated. */
let announced = 0
/** While the state stays behind (the reads failed), read again later with a growing delay. */
let behindTimer: ReturnType<typeof setTimeout> | null = null
let behindWait = 2000
/** A refresh was requested while one was already reading: read again after it. */
let again = false

async function readState(): Promise<void> {
  try {
    const s = await get<StateView>('/api/state')
    app.state = s
    app.online = true
    app.error = null
    const lang = s.role === 'parent' ? s.devices.find((d) => d.current)?.lang : s.device?.lang
    if (lang) setLang(lang)
    if (s.role === 'child') ackReceived(s)
  } catch (e) {
    if (e instanceof ApiError && e.code === 'offline') app.online = false
    else if (e instanceof ApiError && e.code === 'signedOut') {
      app.state = null
      await loadMe()
    } else app.error = e instanceof ApiError ? e.code : 'unexpected'
  }
}

/**
 * Reads the state from the server. A request that arrives while a read is in
 * flight is not absorbed by it: the read repeats once it ends, and also while
 * the state is behind the version the socket announced (bounded to 3 reads).
 */
export function refresh(): Promise<void> {
  if (refreshing) {
    again = true
    return refreshing
  }
  refreshing = (async () => {
    try {
      for (let n = 0; n < 3; n++) {
        again = false
        await readState()
        const behind = app.state !== null && app.state.version < announced
        if (!again && !behind) break
      }
    } finally {
      refreshing = null
      // Still behind after the bounded reads (a 5xx, a network drop): the socket will
      // not announce this version again, so try later instead of showing an old screen.
      if (app.state !== null && app.state.version < announced) {
        if (!behindTimer) {
          behindTimer = setTimeout(() => {
            behindTimer = null
            void refresh()
          }, behindWait)
          behindWait = Math.min(30_000, behindWait * 2)
        }
      } else behindWait = 2000
    }
  })()
  return refreshing
}

/** The child's app got the task: technical confirmation, first instant per attempt. */
function ackReceived(s: StateView): void {
  if (s.role !== 'child' || !s.child?.active) return
  const t = s.child.active
  const key = `r:${t.id}:${t.attempt}`
  if (t.receivedAt !== null || acked.has(key)) return
  acked.add(key)
  post('/api/ack', { taskId: t.id, attempt: t.attempt, kind: 'received' }).catch(() => acked.delete(key))
}

/** The task screen is visible on the child's device. */
export function ackOpened(taskId: string, attempt: number, openedAt: number | null): void {
  const key = `o:${taskId}:${attempt}`
  if (openedAt !== null || acked.has(key) || document.visibilityState !== 'visible') return
  acked.add(key)
  post('/api/ack', { taskId, attempt, kind: 'opened' }).catch(() => acked.delete(key))
}

function connect(): void {
  if (socket || !app.me?.role) return
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`
  let ws: WebSocket
  try {
    ws = new WebSocket(url)
  } catch {
    return
  }
  socket = ws
  let ping: ReturnType<typeof setInterval> | null = null
  ws.onopen = () => {
    app.live = true
    retry = 0
    // Publishing a version cuts the live connections: a new one is the moment to look.
    void checkUpdate()
    ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000)
  }
  ws.onmessage = (ev) => {
    if (ev.data === 'pong') return
    try {
      const m = JSON.parse(String(ev.data)) as { type: string; version: number }
      if (m.type !== 'version') return
      announced = Math.max(announced, m.version)
      if (!app.state || m.version !== app.state.version) void refresh()
    } catch {
      // ignore
    }
  }
  ws.onclose = (ev) => {
    if (ping) clearInterval(ping)
    socket = null
    app.live = false
    if (ev.code === 4001) {
      void loadMe().then(refresh)
      return
    }
    if (document.visibilityState === 'visible') setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++))
  }
}

function disconnect(): void {
  socket?.close()
  socket = null
}

export function startSync(): void {
  connect()
  if (!pollTimer)
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !app.live) {
        void refresh()
        connect()
      }
    }, 30_000)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)
  window.addEventListener('focus', onVisibility)
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', onWorkerMessage)
}

// A push arrived or a notification was tapped: read the state now.
function onWorkerMessage(ev: MessageEvent): void {
  if ((ev.data as { type?: string } | null)?.type === 'refresh') void refresh()
}

export function stopSync(): void {
  disconnect()
  if (pollTimer) clearInterval(pollTimer)
  if (behindTimer) clearTimeout(behindTimer)
  behindTimer = null
  pollTimer = null
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('focus', onVisibility)
  if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', onWorkerMessage)
}

function onVisibility(): void {
  if (document.visibilityState !== 'visible') return
  // After a suspension, re-read the server time and the state.
  invalidate()
  void refresh()
  void flushTaps()
  connect()
}

function onOnline(): void {
  app.online = true
  void flushTaps()
  void refresh()
  connect()
}

/**
 * Ends this device's session (review-01 F3). A pending «Já terminei!» is sent
 * first; while one is still waiting the device does not sign out, so the tap is
 * never thrown away. Nothing on the device is cleared until the server has
 * answered: after a network failure the session stays as it was, and trying
 * again is safe (signing out twice is harmless, also when only the answer was lost).
 */
export async function signOut(): Promise<'done' | 'pendingTaps' | 'unconfirmed'> {
  await flushTaps()
  if (pendingTaps().length > 0) return 'pendingTaps'
  try {
    await post('/auth/logout', {})
  } catch (e) {
    // A session the server no longer knows is signed out already.
    if (!(e instanceof ApiError && e.code === 'signedOut') && isTransient(e)) return 'unconfirmed'
  }
  stopSync()
  try {
    // Empty by now; a tap made in the last instant can no longer be sent by this session.
    localStorage.removeItem('xkytick.taps')
  } catch {
    // ignore
  }
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration()
    await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => undefined)
  }
  app.state = null
  app.me = { role: null, dev: app.me?.dev }
  location.hash = '#/'
  // The start screen needs to know what it knew on a fresh visit, such as whether new families can register.
  await loadMe()
  return 'done'
}

/** The sentence to show when signing out did not happen. */
export function signOutProblem(r: 'done' | 'pendingTaps' | 'unconfirmed'): string | null {
  if (r === 'pendingTaps') return t('There is an “I’m done!” still to send. Connect to the network and try again.')
  if (r === 'unconfirmed') return t('Could not sign out: no connection to the server. Nothing was changed. Try again.')
  return null
}
