// Hash routes (#/, #/ledger, #/task/abc…): the app lives at "/" so the
// installed scope never changes.

function parse(): { path: string; params: URLSearchParams } {
  const raw = location.hash.replace(/^#/, '') || '/'
  const [path, query = ''] = raw.split('?')
  return { path: path || '/', params: new URLSearchParams(query) }
}

export const route = $state(parse())

window.addEventListener('hashchange', () => Object.assign(route, parse()))

// The route state changes at once (not only on the later hashchange event), so a
// screen created right after a navigation already sees the new route.
export function go(path: string): void {
  location.hash = `#${path}`
  Object.assign(route, parse())
}

/** Same as go(), replacing the current history entry (no extra step for Back). */
export function replace(path: string): void {
  history.replaceState(history.state, '', `#${path}`)
  Object.assign(route, parse())
}
