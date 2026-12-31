// The security headers of every answer. Cloudflare serves the built files by
// itself and the Worker answers /, /api and /auth, so both need them:
// vite.config.ts writes this list to `_headers` in the build and worker/index.ts
// adds it to its own answers. This is the only place to change them.

const POLICY = {
  'default-src': "'self'",
  // Only our own files: no inline script, no eval, no other site.
  'script-src': "'self'",
  'style-src': "'self'",
  // Fixed `style="…"` attributes in the screens and drawings. Style sheets and <style> stay limited to our files.
  'style-src-attr': "'unsafe-inline'",
  // Also the live updates: 'self' covers wss: on the same host.
  'connect-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
}

export const SECURITY_HEADERS: [name: string, value: string][] = [
  ['Content-Security-Policy', Object.entries(POLICY).map((d) => d.join(' ')).join('; ')],
  // This host only: other names under the same domain are not ours to decide.
  ['Strict-Transport-Security', 'max-age=31536000'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'no-referrer'],
  ['X-Frame-Options', 'DENY'],
  // The camera reads the pairing code.
  ['Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()'],
]

/** The same list as Cloudflare reads it, for every file it serves by itself. The version is never kept: open apps ask for it. */
export const headersFile = (): string => `/*\n${SECURITY_HEADERS.map(([name, value]) => `  ${name}: ${value}\n`).join('')}/version.json\n  Cache-Control: no-store\n`
