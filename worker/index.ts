// The XkyTick Worker: serves the PWA and the API on one origin. Every /api
// request checks the signed session cookie and, for writes, the Origin; the
// family object then checks the device itself (revocation, role, pending).
// The family, the role and the child always come from the session, never
// from the request body.

import type { CommandRequest, Lang, MeResponse } from '../src/lib/protocol'
import { clearOAuthState, clearSession, googleCallback, googleStart, hasSession, needsRenewal, readSession, sessionCookie } from './auth'
import { FamilyObject, type Reply } from './family'

export { FamilyObject }

const json = (body: unknown, status = 200, headers: [string, string][] = []) =>
  new Response(JSON.stringify(body), {
    status,
    headers: [['Content-Type', 'application/json; charset=utf-8'], ['Cache-Control', 'no-store'], ...headers],
  })

const fail = (code: string, status: number, params?: Record<string, unknown>) => json({ error: { code, params } }, status)

/** The family object's RPC methods, with their declared (plain JSON) return types. */
type FamilyApi = Pick<FamilyObject, 'whoami' | 'parentSignIn' | 'pair' | 'signOut' | 'state' | 'ledger' | 'history' | 'taskDetail' | 'stats' | 'exportData' | 'importData' | 'verifyLedger' | 'command' | 'ack' | 'setPush' | 'fetch'>

const family = (env: Env): FamilyApi => {
  const ns = env.FAMILY as DurableObjectNamespace<FamilyObject>
  return ns.get(ns.idFromName(env.FAMILY_NAME || 'family')) as unknown as FamilyApi
}
const dev = (env: Env) => env.DEV_LOGIN === 'true'

function reply<T>(r: Reply<T>, headers: [string, string][] = []): Response {
  return 'ok' in r ? json(r.ok, 200, headers) : fail(r.error.code, r.status, r.error.params)
}

/** Ordinary requests are small; only a restore of a full export may be large. */
const MAX_BODY = 64_000
const MAX_IMPORT = 16 * 1024 * 1024

async function body<T>(req: Request, max = MAX_BODY): Promise<T | null> {
  try {
    const declared = Number(req.headers.get('Content-Length') ?? '0')
    if (declared > max) return null
    const text = await req.text()
    if (text.length > max) return null
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/** Cookies are SameSite=Lax; state-changing requests and sockets must also come from our own pages. */
function sameOrigin(req: Request): boolean {
  if ((req.method === 'GET' || req.method === 'HEAD') && req.headers.get('Upgrade') !== 'websocket') return true
  const origin = req.headers.get('Origin')
  return origin !== null && origin === new URL(req.url).origin
}

const langOf = (v: unknown, req: Request): Lang =>
  v === 'pt-PT' || v === 'en-US' ? v : (req.headers.get('Accept-Language') ?? '').toLowerCase().startsWith('pt') ? 'pt-PT' : 'en-US'

function deviceLabel(req: Request, given: unknown): string {
  if (typeof given === 'string' && given.trim()) return given.trim().slice(0, 40)
  const ua = req.headers.get('User-Agent') ?? ''
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Mac OS X/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Linux/.test(ua)) return 'Linux'
  return 'Browser'
}

const SECURITY_HEADERS: [string, string][] = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'no-referrer'],
  ['X-Frame-Options', 'DENY'],
  ['Permissions-Policy', 'camera=(self), microphone=(), geolocation=()'],
]

function withSecurity(res: Response): Response {
  if (res.status === 101) return res
  const r = new Response(res.body, res)
  for (const [k, v] of SECURITY_HEADERS) r.headers.set(k, v)
  return r
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname
    try {
      if (path.startsWith('/auth/')) return withSecurity(await auth(req, env, path))
      if (path.startsWith('/api/')) {
        if (!sameOrigin(req)) return withSecurity(fail('forbidden', 403))
        return withSecurity(await api(req, env, path))
      }
      return withSecurity(path === '/' ? await home(req, env) : await env.ASSETS.fetch(req))
    } catch (e) {
      console.error('request failed', path, e instanceof Error ? e.message : 'unknown')
      return withSecurity(fail('unexpected', 500))
    }
  },
} satisfies ExportedHandler<Env>

/**
 * The address / is the app for a device that signed in or paired (phones that
 * installed it open there) and the landing page for everyone else. /app/ is
 * always the app.
 */
async function home(req: Request, env: Env): Promise<Response> {
  const app = hasSession(req)
  const page = await env.ASSETS.fetch(app ? new Request(new URL('/app/', req.url), req) : req)
  const res = new Response(page.body, page)
  res.headers.set('Cache-Control', 'private, no-cache')
  res.headers.set('Vary', 'Cookie')
  if (app) res.headers.set('X-XkyTick-Page', 'app') // read by public/sw.js
  return res
}

async function auth(req: Request, env: Env, path: string): Promise<Response> {
  if (path === '/auth/login' && req.method === 'GET') {
    if (!env.GOOGLE_CLIENT_ID) return fail('signInNotConfigured', 503)
    return googleStart(req, env)
  }

  if (path === '/auth/callback' && req.method === 'GET') {
    const r = await googleCallback(req, env)
    const home = new URL('/', req.url)
    const start = new URL('/app/', req.url)
    if ('error' in r) {
      start.hash = `/start?error=${encodeURIComponent(r.error)}`
      return new Response(null, { status: 302, headers: [['Location', start.toString()], ['Set-Cookie', clearOAuthState(req)]] })
    }
    const s = await family(env).parentSignIn(r.sub, deviceLabel(req, null), langOf(null, req), env.PARENT_REBIND === 'true')
    if ('error' in s) {
      start.hash = `/start?error=${encodeURIComponent(s.error.code)}`
      return new Response(null, { status: 302, headers: [['Location', start.toString()], ['Set-Cookie', clearOAuthState(req)]] })
    }
    return new Response(null, {
      status: 302,
      headers: [
        ['Location', home.toString()],
        ['Set-Cookie', clearOAuthState(req)],
        ['Set-Cookie', await sessionCookie(req, s.ok.deviceId, env)],
      ],
    })
  }

  if (path === '/auth/logout' && req.method === 'POST') {
    if (!sameOrigin(req)) return fail('forbidden', 403)
    const s = await readSession(req, env)
    if (s) await family(env).signOut(s.d)
    return json({ ok: true }, 200, [['Set-Cookie', clearSession(req)]])
  }

  // Local development only (DEV_LOGIN=true in .dev.vars): parent session without Google.
  if (path === '/auth/dev' && req.method === 'POST' && dev(env)) {
    if (!sameOrigin(req)) return fail('forbidden', 403)
    const b = await body<{ lang?: string; label?: string }>(req)
    const s = await family(env).parentSignIn('dev-parent', deviceLabel(req, b?.label), langOf(b?.lang, req))
    if ('error' in s) return fail(s.error.code, s.status)
    return json({ ok: true }, 200, [['Set-Cookie', await sessionCookie(req, s.ok.deviceId, env)]])
  }

  return fail('notFound', 404)
}

async function api(req: Request, env: Env, path: string): Promise<Response> {
  const stub = family(env)
  const url = new URL(req.url)

  // Pairing: the child's installed app has no session yet.
  if (path === '/api/pair' && req.method === 'POST') {
    const b = await body<{ code?: string; label?: string; lang?: string }>(req)
    if (!b || typeof b.code !== 'string' || b.code.length > 40) return fail('badRequest', 400)
    const r = await stub.pair(b.code, deviceLabel(req, b.label), langOf(b.lang, req))
    if ('error' in r) return fail(r.error.code, r.status)
    return json({ ok: true }, 200, [['Set-Cookie', await sessionCookie(req, r.ok.deviceId, env)]])
  }

  const session = await readSession(req, env)
  const who = session ? await stub.whoami(session.d) : null

  if (path === '/api/me' && req.method === 'GET') {
    const me: MeResponse = {
      role: who?.role ?? null,
      pending: who?.pending || undefined,
      dev: dev(env) || undefined,
      vapidPublicKey: env.VAPID_PUBLIC_KEY || undefined,
    }
    // Every start of the app passes here: a cookie for a revoked device is
    // dropped, and one in use is renewed long before it runs out.
    if (session && !who) return json(me, 200, [['Set-Cookie', clearSession(req)]])
    return json(me, 200, session && needsRenewal(session) ? [['Set-Cookie', await sessionCookie(req, session.d, env)]] : [])
  }

  if (!session || !who) return fail('signedOut', 401)
  const d = session.d

  if (path === '/api/live' && req.headers.get('Upgrade') === 'websocket') {
    const headers = new Headers({ Upgrade: 'websocket', 'X-Device-Id': d })
    return stub.fetch(new Request('https://family/live', { headers }))
  }
  if (path === '/api/state' && req.method === 'GET') return reply(await stub.state(d))
  if (path === '/api/ledger' && req.method === 'GET') {
    const before = url.searchParams.get('before')
    return reply(await stub.ledger(d, url.searchParams.get('child') ?? '', before ? Number(before) : null))
  }
  if (path === '/api/history' && req.method === 'GET') return reply(await stub.history(d, url.searchParams.get('child') ?? ''))
  if (path === '/api/task' && req.method === 'GET') return reply(await stub.taskDetail(d, url.searchParams.get('id') ?? ''))
  if (path === '/api/stats' && req.method === 'GET')
    return reply(await stub.stats(d, url.searchParams.get('child') ?? '', url.searchParams.get('from'), url.searchParams.get('to')))
  if (path === '/api/export' && req.method === 'GET') {
    const r = await stub.exportData(d)
    return reply(r, [['Content-Disposition', 'attachment; filename="xkytick-export.json"']])
  }
  if (path === '/api/verify' && req.method === 'GET') return reply(await stub.verifyLedger(d))
  if (path === '/api/commands' && req.method === 'POST') {
    const b = await body<CommandRequest>(req)
    if (!b || typeof b.key !== 'string' || !b.cmd || typeof b.cmd.type !== 'string') return fail('badRequest', 400)
    const r = await stub.command(d, b.key, b.cmd)
    if ('error' in r) return fail(r.error.code, r.status, r.error.params)
    const res = r.ok
    // A revoked own device also loses its cookie.
    const own = 'ok' in res && res.ok && res.ok.revoked === d
    return json(res, 'error' in res ? (res.error.code === 'forbidden' ? 403 : 409) : 200, own ? [['Set-Cookie', clearSession(req)]] : [])
  }
  if (path === '/api/import' && req.method === 'POST') {
    if (Number(req.headers.get('Content-Length') ?? '0') > MAX_IMPORT) return fail('tooLarge', 413, { max: MAX_IMPORT })
    const b = await body<unknown>(req, MAX_IMPORT)
    if (!b) return fail('importInvalid', 400)
    return reply(await stub.importData(d, b))
  }
  if (path === '/api/ack' && req.method === 'POST') {
    const b = await body<{ deliveryId?: string; taskId?: string; attempt?: number; kind?: 'received' | 'opened' }>(req)
    if (!b) return fail('badRequest', 400)
    return reply(await stub.ack(d, b))
  }
  if (path === '/api/push' && req.method === 'POST') {
    const b = await body<{ subscription: unknown }>(req)
    if (!b) return fail('badRequest', 400)
    return reply(await stub.setPush(d, b.subscription ?? null))
  }
  return fail('notFound', 404)
}
