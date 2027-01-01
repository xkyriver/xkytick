// Which versions with something new this device has not been told about.
// The last one seen is kept on the device; losing it only shows the notice again.
import type { Release } from './news'

const KEY = 'xkytick.newsSeen'

const parts = (v: string) => v.split('.').map(Number)
const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)]
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0
}

const valid = (v: string | null): v is string => !!v && /^\d+\.\d+\.\d+$/.test(v)

/**
 * What this device has not been told, newest first, fixes included. Fixes
 * alone (1.2.3) are no reason for a notice: then there is nothing to tell.
 * With nothing kept yet, `since` (when the device signed in) tells a new
 * device, told nothing, from one that used an older version, told only the
 * latest version with something new and its fixes.
 */
export function unseen(news: Release[], seen: string | null, since: number): Release[] {
  const feature = news.findIndex((r) => r.version.endsWith('.0'))
  if (feature < 0) return []
  if (valid(seen)) return newer(news[feature].version, seen) ? news.filter((r) => newer(r.version, seen)) : []
  return since < Date.parse(news[feature].date) ? news.slice(0, feature + 1) : []
}

/** What to tell now. A new device starts from the current version. */
export function toTell(news: Release[], since: number): Release[] {
  try {
    const seen = localStorage.getItem(KEY)
    const list = unseen(news, seen, since)
    // Fixes not told stay unseen: they come with the next notice.
    if (!list.length && !valid(seen)) markSeen(news)
    return list
  } catch {
    return [] // No storage: better silent than telling it every time.
  }
}

/** From that version to the current one, or everything when it is not in the list. */
export function startingAt(news: Release[], version: string | null): Release[] {
  const last = news.findIndex((r) => r.version === version)
  return last < 0 ? news : news.slice(0, last + 1)
}

export function markSeen(news: Release[]): void {
  try {
    localStorage.setItem(KEY, news[0].version)
  } catch {
    // see above
  }
}
