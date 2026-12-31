/// <reference lib="dom" />
// review-01 · client failures found together with the independent reviewer:
// F1 (a failed first read is not "no session"), F3 (signing out never throws
// away a pending tap) and F4 (the screen catches up after accepted taps).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Fn = (...a: unknown[]) => Promise<unknown>
const calls: { method: string; path: string }[] = []
let onGet: Fn = async () => ({ role: null })
let onPost: Fn = async () => ({ ok: true })
let onCommand: Fn = async () => ({ status: 'applied' })

vi.mock('./clock.svelte', () => ({ serverNow: () => 1_000_000, invalidate: () => undefined }))
vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api')
  return {
    ...actual,
    get: (path: string) => (calls.push({ method: 'GET', path }), onGet(path)),
    post: (path: string, body: unknown) => (calls.push({ method: 'POST', path }), onPost(path, body)),
    command: (cmd: unknown, key: string) => onCommand(cmd, key),
  }
})

// The minimum of a browser the store touches.
const listeners = () => ({ addEventListener: () => undefined, removeEventListener: () => undefined })
let sockets: { onmessage?: (ev: { data: string }) => void; onopen?: () => void }[] = []
class FakeSocket {
  static OPEN = 1
  readyState = 0
  onmessage?: (ev: { data: string }) => void
  onopen?: () => void
  onclose?: () => void
  constructor() {
    sockets.push(this)
  }
  send() {}
  close() {}
}
Object.assign(globalThis, {
  document: { visibilityState: 'visible', ...listeners() },
  window: listeners(),
  location: { protocol: 'http:', host: 'test.localhost', hash: '#/settings' },
  WebSocket: FakeSocket,
})

const { ApiError } = await import('./api')
const store = await import('./store.svelte')
const taps = await import('./taps')
const { app } = store

const child = { role: 'child', childId: 'c1', deviceId: 'd1', pending: false } as never
// Read through these: assigning `never` values narrows `app` for the type checker.
const role = () => (app.me as { role: string | null } | null)?.role
const version = () => (app.state as { version: number } | null)?.version
const offline = () => Promise.reject(new ApiError('offline', 0))

beforeEach(() => {
  calls.length = 0
  sockets = []
  onGet = async () => ({ role: null })
  onPost = async () => ({ ok: true })
  onCommand = async () => ({ status: 'applied' })
})
afterEach(() => {
  store.stopSync()
  vi.useRealTimers()
})

describe('F1 · the first read of the session', () => {
  it('no network or a 5xx is "unknown": no session is assumed', async () => {
    app.me = null
    onGet = offline
    expect(await store.loadMe()).toBe('unknown')
    expect(app.me).toBeNull()
    onGet = () => Promise.reject(new ApiError('unexpected', 503))
    expect(await store.loadMe()).toBe('unknown')
    expect(app.me).toBeNull()
  })

  it('an answer is definitive: a session, or none', async () => {
    app.me = null
    onGet = async () => child
    expect(await store.loadMe()).toBe('known')
    expect(app.me).toMatchObject({ role: 'child' })
    app.me = null
    onGet = () => Promise.reject(new ApiError('signedOut', 401))
    expect(await store.loadMe()).toBe('known')
    expect(app.me).toEqual({ role: null })
  })
})

describe('F3 · signing out', () => {
  it('a tap still to send keeps the device signed in, and nothing is sent to sign out', async () => {
    app.me = child
    onCommand = () => Promise.reject(new ApiError('unexpected', 503))
    taps.tap('task-f3', 1, 0)
    expect(await store.signOut()).toBe('pendingTaps')
    expect(taps.pendingTaps()).toHaveLength(1)
    expect(calls.filter((c) => c.path === '/auth/logout')).toHaveLength(0)
    expect(app.me).toMatchObject({ role: 'child' })
    expect(store.signOutProblem('pendingTaps')).toMatch(/still to send/)
  })

  it('a sign-out the server did not confirm changes nothing on the device', async () => {
    app.me = child
    onCommand = async () => ({ status: 'applied' }) // the tap of the previous test goes out first
    onPost = (path) => (path === '/auth/logout' ? offline() : Promise.resolve({ ok: true }))
    expect(await store.signOut()).toBe('unconfirmed')
    expect(taps.pendingTaps()).toHaveLength(0)
    expect(app.me).toMatchObject({ role: 'child' })
    expect(location.hash).toBe('#/settings')
  })

  it('a confirmed sign-out, or a session already gone, signs out', async () => {
    app.me = child
    onGet = async (path) => (path === '/api/me' ? { role: null, open: true } : null)
    expect(await store.signOut()).toBe('done')
    expect(app.me).toEqual({ role: null, open: true }) // the start screen can invite someone new
    expect(location.hash).toBe('#/')
    app.me = child
    onPost = () => Promise.reject(new ApiError('signedOut', 401))
    expect(await store.signOut()).toBe('done')
    expect(role()).toBeNull()
  })
})

describe('F4 · the screen catches up after an accepted tap', () => {
  it('an accepted tap stays shown until the state shows the request', async () => {
    onCommand = async () => ({ status: 'applied' })
    taps.tap('task-f4', 1, 2)
    await taps.flushTaps()
    expect(taps.pendingFor('task-f4', 1, 2)).toBeNull()
    expect(taps.acceptedFor('task-f4', 1, 2)).not.toBeNull()
    expect(taps.acceptedFor('task-f4', 1, 3)).toBeNull() // a later round is not this tap
    taps.forgetAccepted('task-f4', 1)
    expect(taps.acceptedFor('task-f4', 1, 2)).toBeNull()
  })

  it('a refused or stale tap is not kept as sent', async () => {
    onCommand = async () => ({ status: 'stale' })
    taps.tap('task-f4-stale', 1, 0)
    await taps.flushTaps()
    expect(taps.acceptedFor('task-f4-stale', 1, 0)).toBeNull()
  })

  it('with the socket open, reads that keep failing behind the announced version are tried again later', async () => {
    vi.useFakeTimers()
    app.me = child
    app.state = { role: 'child', version: 1, child: { active: null }, device: null } as never
    store.startSync()
    expect(sockets).toHaveLength(1)
    onGet = () => Promise.reject(new ApiError('unexpected', 503))
    sockets[0].onmessage?.({ data: JSON.stringify({ type: 'version', version: 9 }) })
    await vi.advanceTimersByTimeAsync(0)
    expect(calls.filter((c) => c.path === '/api/state')).toHaveLength(3)
    expect(version()).toBe(1)
    onGet = async () => ({ role: 'child', version: 9, child: { active: null }, device: null })
    await vi.advanceTimersByTimeAsync(2000)
    expect(version()).toBe(9)
  })
})
