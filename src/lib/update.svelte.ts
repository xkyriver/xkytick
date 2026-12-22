// Tells the open app that a newer version was published. The build writes
// /version.json with the name of its main script (vite.config.ts); an app
// running another script is out of date. The service worker cannot tell: its
// own file rarely changes. Nothing reloads by itself: the user presses the
// button, and a stored «Já terminei!» survives the reload.

export const update = $state({ ready: false, snoozed: false })

const CHECK_MS = 5 * 60_000
const SNOOZE_MS = 4 * 3600_000
const running = new URL(import.meta.url).pathname
let checking = false

export async function checkUpdate(): Promise<void> {
  if (checking || update.ready || document.visibilityState !== 'visible') return
  checking = true
  try {
    const res = await fetch('/version.json', { cache: 'no-store' })
    const { entry } = (await res.json()) as { entry?: unknown }
    if (res.ok && typeof entry === 'string' && entry !== running) update.ready = true
  } catch {
    // No network, or no such file (development): try again later.
  } finally {
    checking = false
  }
}

/** Checks now, on return to the app and every few minutes while it is open. */
export function watchUpdates(): () => void {
  const check = () => void checkUpdate()
  check()
  const timer = setInterval(check, CHECK_MS)
  document.addEventListener('visibilitychange', check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

export function snoozeUpdate(): void {
  update.snoozed = true
  setTimeout(() => (update.snoozed = false), SNOOZE_MS)
}

export const applyUpdate = (): void => location.reload()
