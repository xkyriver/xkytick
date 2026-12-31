// XkyTick service worker.
// - Shows Web Push alerts and confirms technical receipt to the server.
// - Opens the app on tap.
// - Caches only the app shell. Never caches /api or /auth: every state comes
//   from the server, so an old copy can never show a wrong balance or task.

// Icons and the manifest keep their names, so raise the number when they change: it drops the stored copies.
const CACHE = 'xkytick-shell-v6'
const SHELL = ['/app/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  // Navigations: network first, so a new version shows up at once. The address /
  // is the app only for a device with a session (worker/index.ts says which it
  // sent); the landing page is never kept in the app's place.
  if (req.mode === 'navigate') {
    if (url.pathname !== '/' && url.pathname !== '/app/') return
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (url.pathname === '/app/' || res.headers.get('X-XkyTick-Page') === 'app')) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('/app/', copy))
          }
          return res
        })
        .catch(() => caches.match('/app/').then((r) => r || new Response('Offline', { status: 503 }))),
    )
    return
  }

  // Built assets have hashed names: cache first is safe.
  if (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname) || /\.(png|svg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            // For about a minute after a publication a server may not have a new
            // file yet. A page sent in its place must never be kept as the file.
            if (res.ok && !(res.headers.get('Content-Type') || '').includes('text/html')) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }
  const title = data.title || 'XkyTick'
  const options = {
    body: data.body || '',
    tag: data.tag || undefined,
    renotify: !!data.tag,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: data.url || '/', deliveryId: data.deliveryId || null },
    requireInteraction: data.kind === 'start' || data.kind === 'deadline' || data.kind === 'checkTaskParent',
  }
  const shown = self.registration.showNotification(title, options)
  // Technical receipt: the app got the message and showed it. This is not
  // proof that a person saw it.
  const ack = data.deliveryId
    ? fetch('/api/ack', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deliveryId: data.deliveryId }),
      }).catch(() => undefined)
    : Promise.resolve()
  // Ask open windows to refresh now.
  const nudge = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((list) => list.forEach((c) => c.postMessage({ type: 'refresh' })))
  event.waitUntil(Promise.all([shown, ack, nudge]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        const open = new URL(c.url)
        if (open.origin === self.location.origin && (open.pathname === '/' || open.pathname === '/app/') && 'focus' in c) {
          c.postMessage({ type: 'refresh' })
          // The app may be open at / or at /app/: stay there, so it changes screen without reloading.
          const screen = open.origin + open.pathname + new URL(target).hash
          return c.focus().then((w) => (w && 'navigate' in w && w.url !== screen ? w.navigate(screen) : w))
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
