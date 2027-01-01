// Device capabilities: Web Push, sound and keeping the screen on. Nothing here
// promises more than the platform gives: on iPhone, push needs the app on the
// Home Screen (iOS 16.4+), a custom melody only plays while the app is visible
// after a tap, and the screen may still lock (NOTIFICATIONS.md).

import { post } from './api'

export type PushSupport = 'supported' | 'needs-install' | 'unsupported' | 'insecure'

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isAndroid = () => /Android/.test(navigator.userAgent)

export function pushSupport(): PushSupport {
  if (!window.isSecureContext) return 'insecure'
  const available = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isIOS() && !isStandalone()) return 'needs-install'
  return available ? 'supported' : 'unsupported'
}

export const permission = (): NotificationPermission | 'unsupported' => ('Notification' in window ? Notification.permission : 'unsupported')

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Must run from a tap: asks for permission and registers this installation. */
export async function enablePush(vapidPublicKey: string): Promise<void> {
  const p = await Notification.requestPermission()
  if (p !== 'granted') throw new Error(p === 'denied' ? 'denied' : 'dismissed')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey) }))
  await post('/api/push', { subscription: sub.toJSON() })
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  await post('/api/push', { subscription: null })
  await sub?.unsubscribe()
}

/** Re-sends this installation's subscription after a start (keeps the server in step). */
export async function syncPush(): Promise<void> {
  if (pushSupport() !== 'supported' || permission() !== 'granted') return
  const sub = await currentSubscription()
  if (sub) await post('/api/push', { subscription: sub.toJSON() }).catch(() => undefined)
}

// ── Sound: an original short tune synthesised with WebAudio (no audio files) ──

let ctx: AudioContext | null = null
let loop: ReturnType<typeof setInterval> | null = null
let stopAt = 0
const soundListeners = new Set<() => void>()

/** Tells when sound starts or stops being available (a phone call can stop it). */
export function onSoundChange(f: () => void): () => void {
  soundListeners.add(f)
  return () => soundListeners.delete(f)
}

/** Call from a tap: browsers only allow audio after a user gesture. */
export async function unlockSound(): Promise<boolean> {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      ctx.addEventListener('statechange', () => soundListeners.forEach((f) => f()))
    }
    if (ctx.state !== 'running') await ctx.resume()
    const b = ctx.createBuffer(1, 1, 22050)
    const s = ctx.createBufferSource()
    s.buffer = b
    s.connect(ctx.destination)
    s.start()
    return ctx.state === 'running'
  } catch {
    return false
  }
}

export const soundReady = () => ctx?.state === 'running'

const TUNE: [number, number][] = [
  [523.25, 0],
  [659.25, 0.18],
  [783.99, 0.36],
  [1046.5, 0.54],
  [783.99, 0.78],
  [1046.5, 0.96],
]

function playOnce(): void {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime + 0.02
  for (const [f, at] of TUNE) {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'triangle'
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t0 + at)
    g.gain.exponentialRampToValueAtTime(0.25, t0 + at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.17)
    o.connect(g).connect(ctx.destination)
    o.start(t0 + at)
    o.stop(t0 + at + 0.2)
  }
}

/** Repeats the tune for at most `limitMs` (30 s by default) until stopTune(). */
export function playTune(limitMs = 30_000): boolean {
  if (!soundReady()) return false
  stopTune()
  stopAt = Date.now() + limitMs
  playOnce()
  loop = setInterval(() => (Date.now() > stopAt ? stopTune() : playOnce()), 2200)
  return true
}

export function stopTune(): void {
  if (loop) clearInterval(loop)
  loop = null
}

export const tunePlaying = () => loop !== null

// ── Screen Wake Lock, only in the foreground while a task runs ────────────────

let lock: WakeLockSentinel | null = null
let wanted = false
let settling = false

/** Asks for the screen to stay on, or lets it go. Safe to call at any time. */
export function keepAwake(on: boolean): void {
  wanted = on
  void settle()
}

/**
 * Brings the lock in line with the last wish. Taking and releasing it are
 * asynchronous, so one pass at a time: two overlapping calls could otherwise
 * end with the screen free to turn off in the middle of a task.
 */
async function settle(): Promise<void> {
  if (settling || !('wakeLock' in navigator)) return
  settling = true
  try {
    for (;;) {
      const need = wanted && document.visibilityState === 'visible'
      if (need === !!lock) return
      if (lock) {
        await lock.release()
        lock = null
      } else {
        const l = await navigator.wakeLock.request('screen')
        lock = l
        l.addEventListener('release', () => {
          if (lock === l) lock = null
        })
      }
    }
  } catch {
    // Refused (low battery, for example): tried again when the app comes back.
  } finally {
    settling = false
  }
}

// The system drops the lock and may stop the audio while the app is hidden.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    void settle()
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined)
  })
}
