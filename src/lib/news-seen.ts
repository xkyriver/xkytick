// Which versions with something new this device has not been told about.
// The last one seen is kept on the device; losing it only shows the notice again.
import type { Release } from './news'

const KEY = 'xkytick.newsSeen'

const parts = (v: string) => v.split('.').map(Number)
const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)]
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0
}

/**
 * The versions to tell about, newest first. A simple fix (1.2.3) never counts.
 * With nothing kept yet, `since` (when the device signed in) tells a new
 * device, told nothing, from one that used an older version, told the latest.
 */
export function unseen(news: Release[], seen: string | null, since: number): Release[] {
  const features = news.filter((r) => r.version.endsWith('.0'))
  if (seen && /^\d+\.\d+\.\d+$/.test(seen)) return features.filter((r) => newer(r.version, seen))
  return features.slice(0, 1).filter((r) => since < Date.parse(r.date))
}

/** What to tell now. When there is nothing, the current version counts as seen. */
export function toTell(news: Release[], since: number): Release[] {
  try {
    const list = unseen(news, localStorage.getItem(KEY), since)
    if (!list.length) markSeen(news)
    return list
  } catch {
    return [] // No storage: better silent than telling it every time.
  }
}

export function markSeen(news: Release[]): void {
  try {
    localStorage.setItem(KEY, news[0].version)
  } catch {
    // see above
  }
}
