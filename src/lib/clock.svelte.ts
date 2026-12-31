// Server time on this device. Each API answer carries the server's instant;
// with the round trip and the monotonic clock (performance.now) the client
// estimates the server time without trusting the phone's wall clock. After a
// suspension or a jump of the wall clock, the next answer resynchronizes.
// Seconds pass locally: nothing here talks to the server once per second.

interface Sample {
  base: number
  rtt: number
  at: number
}

let samples: Sample[] = []
let base: number | null = null
/** Fallback after a suspension: server minus wall clock, from the last good sample. */
let wallOffset = 0
let lastWallMinusMono = Date.now() - performance.now()

export const clock = $state({ now: Date.now(), synced: false })

export function sample(serverNow: number, p0: number, p1: number): void {
  if (!Number.isFinite(serverNow)) return
  const rtt = Math.max(0, p1 - p0)
  samples = [...samples.filter((s) => p1 - s.at < 10 * 60_000), { base: serverNow - (p0 + p1) / 2, rtt, at: p1 }].slice(-8)
  const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a))
  base = best.base
  wallOffset = serverNow + rtt / 2 - Date.now()
  clock.synced = true
  clock.now = serverNow_()
}

function serverNow_(): number {
  return base !== null ? performance.now() + base : Date.now() + wallOffset
}

/** Best estimate of the server's current instant (epoch ms). */
export const serverNow = (): number => serverNow_()

/** Forget the monotonic samples (e.g. after the app was suspended); use the wall clock until the next answer. */
export function invalidate(): void {
  samples = []
  base = null
  clock.synced = false
}

let timer: ReturnType<typeof setInterval> | null = null

export function startTicking(): void {
  if (timer) return
  timer = setInterval(() => {
    // A jump of the wall clock (user changed the time) or a long freeze of the
    // monotonic clock means the samples may be stale.
    const wm = Date.now() - performance.now()
    if (Math.abs(wm - lastWallMinusMono) > 2000) invalidate()
    lastWallMinusMono = wm
    clock.now = serverNow_()
  }, 250)
}

export function stopTicking(): void {
  if (timer) clearInterval(timer)
  timer = null
}
