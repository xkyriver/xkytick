// Sessions and the parent's Google sign-in (pattern from XkyMeet). The Worker
// keeps no Google tokens: only a signed cookie naming this installation's
// device id. The family object checks on every request that the device still
// exists and was not revoked, so revoking cuts access at once.

export interface Session {
  /** Device id in the family object. */
  d: string
  /** Expiry, seconds since the epoch. */
  exp: number
}

const SESSION_COOKIE = 'xkt_session'
const STATE_COOKIE = 'xkt_oauth'
/** Long-lived: the child's installation must not be logged out; revocation is server-side. */
const SESSION_DAYS = 180
/** A session in use is renewed once it is this old, so time alone never signs a device out. */
const RENEW_AFTER_DAYS = 30

const enc = new TextEncoder()

function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function unb64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function sign(value: unknown, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(value)))
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)))
  return `${body}.${b64url(mac)}`
}

export async function verify<T>(token: string, secret: string): Promise<T | null> {
  const [body, mac] = token.split('.')
  if (!body || !mac) return null
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(secret), unb64url(mac) as Uint8Array<ArrayBuffer>, enc.encode(body))
    return ok ? (JSON.parse(new TextDecoder().decode(unb64url(body))) as T) : null
  } catch {
    return null
  }
}

export function cookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return null
}

function setCookie(name: string, value: string, maxAge: number, path = '/', secure = true): string {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax`
}

/** Plain http only on a local development host (wrangler dev). */
const isSecure = (req: Request) => new URL(req.url).protocol === 'https:'

/** Whether this browser was given a session, valid or not: enough to choose a page, never to answer data. */
export const hasSession = (req: Request): boolean => !!cookie(req, SESSION_COOKIE)

export async function readSession(req: Request, env: Env): Promise<Session | null> {
  const raw = cookie(req, SESSION_COOKIE)
  if (!raw) return null
  const s = await verify<Session>(raw, env.SESSION_SECRET)
  if (!s || typeof s.d !== 'string' || s.exp < Date.now() / 1000) return null
  return s
}

export async function sessionCookie(req: Request, deviceId: string, env: Env): Promise<string> {
  const s: Session = { d: deviceId, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 }
  return setCookie(SESSION_COOKIE, await sign(s, env.SESSION_SECRET), SESSION_DAYS * 86400, '/', isSecure(req))
}

export const needsRenewal = (s: Session): boolean => s.exp - Date.now() / 1000 < (SESSION_DAYS - RENEW_AFTER_DAYS) * 86400

export const clearSession = (req: Request): string => setCookie(SESSION_COOKIE, '', 0, '/', isSecure(req))

const list = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)

export const parentAllowed = (email: string, env: Env) => list(env.ALLOWED_PARENT_EMAILS).includes(email.toLowerCase())

// ── Google OpenID Connect, authorization code flow ────────────────────────────

interface OAuthState {
  state: string
  nonce: string
  exp: number
}

export async function googleStart(req: Request, env: Env): Promise<Response> {
  const origin = new URL(req.url).origin
  const st: OAuthState = { state: crypto.randomUUID(), nonce: crypto.randomUUID(), exp: Math.floor(Date.now() / 1000) + 600 }
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID)
  u.searchParams.set('redirect_uri', `${origin}/auth/callback`)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('scope', 'openid email')
  u.searchParams.set('state', st.state)
  u.searchParams.set('nonce', st.nonce)
  u.searchParams.set('prompt', 'select_account')
  return new Response(null, {
    status: 302,
    headers: { Location: u.toString(), 'Set-Cookie': setCookie(STATE_COOKIE, await sign(st, env.SESSION_SECRET), 600, '/auth', isSecure(req)) },
  })
}

export interface GoogleIdentity {
  sub: string
  email: string
}

/** Checks the callback and returns who signed in, or an error code for the page. */
export async function googleCallback(req: Request, env: Env): Promise<GoogleIdentity | { error: string }> {
  const url = new URL(req.url)
  const raw = cookie(req, STATE_COOKIE)
  const st = raw ? await verify<OAuthState>(raw, env.SESSION_SECRET) : null
  if (!st || st.exp < Date.now() / 1000 || url.searchParams.get('state') !== st.state) return { error: 'state' }
  const code = url.searchParams.get('code')
  if (!code) return { error: url.searchParams.get('error') ?? 'code' }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/auth/callback`,
      grant_type: 'authorization_code',
    }),
  })
  if (!res.ok) return { error: 'token' }
  const { id_token } = (await res.json()) as { id_token?: string }
  if (!id_token) return { error: 'token' }
  // The ID token comes straight from Google's token endpoint over TLS, so
  // OpenID Connect Core 3.1.3.7 allows skipping its signature; the claims are
  // still checked (issuer, audience, expiry, nonce, verified address).
  const claims = JSON.parse(new TextDecoder().decode(unb64url(id_token.split('.')[1] ?? ''))) as {
    iss?: string
    aud?: string
    exp?: number
    nonce?: string
    sub?: string
    email?: string
    email_verified?: boolean
  }
  if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') return { error: 'token' }
  if (claims.aud !== env.GOOGLE_CLIENT_ID || (claims.exp ?? 0) < Date.now() / 1000 || claims.nonce !== st.nonce) return { error: 'token' }
  if (!claims.sub || !claims.email || claims.email_verified !== true) return { error: 'email' }
  if (!parentAllowed(claims.email, env)) return { error: 'notAllowed' }
  return { sub: claims.sub, email: claims.email.toLowerCase() }
}

export const clearOAuthState = (req: Request): string => setCookie(STATE_COOKIE, '', 0, '/auth', isSecure(req))
