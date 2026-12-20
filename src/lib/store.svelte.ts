// The app's view of the family: one StateView from the server, refreshed when
// the live socket announces a new version, when the app comes back to the
// foreground, and every 30 s while visible if the socket is down. The client
// never computes a balance; it only displays what the server sent.

import { ApiError, get, post } from './api'
import { invalidate } from './clock.svelte'
import type { MeResponse, StateView } from './protocol'
import { setLang } from './i18n/index.svelte'
import { flushTaps } from './taps'

export const app = $state<{
  me: MeResponse | null
  state: StateView | null
  booted: boolean
  online: boolean
  live: boolean
  error: string | null
}>({ me: null, state: null, booted: false, online: true, live: false, error: null })

let socket: WebSocket | null = null
let retry = 0
let pollTimer: ReturnType<typeof setInterval> | null = null
let refreshing: Promise<void> | null = null
const acked = new Set<string>()

export async function loadMe(): Promise<void> {
  try {
    app.me = await get<MeResponse>('/api/me')
    app.online = true
  } catch (e) {
    app.online = !(e instanceof ApiError && e.code === 'offline')
    app.me = app.me ?? { role: null }
  }
}

/** Latest version announced by the live socket; a read behind it is repeated. */
let announced = 0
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

export async function signOut(): Promise<void> {
  try {
    await post('/auth/logout', {})
  } finally {
    stopSync()
    try {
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
  }
}
