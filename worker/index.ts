// The XkyTick Worker: serves the PWA and the API on one origin. Every /api
// request checks the signed session cookie and, for writes, the Origin; the
// family object then checks the device itself (revocation, role, pending).
// The family, the role and the child always come from the session, never
// from the request body.

import type { CommandRequest, Lang, MeResponse } from '../src/lib/protocol'
import { TERMS_VERSION } from '../src/lib/terms'
import { normaliseCode } from '../src/server/engine'
import { clearOAuthState, clearSession, clearSignup, googleCallback, googleStart, hasSession, needsRenewal, readSession, readSignup, sessionCookie, signupCookie, sourceOf } from './auth'
import type { Reply } from './db'
import { DirectoryObject } from './directory'
import { FamilyObject } from './family'

export { DirectoryObject, FamilyObject }

const json = (body: unknown, status = 200, headers: [string, string][] = []) =>
  new Response(JSON.stringify(body), {
    status,
    headers: [['Content-Type', 'application/json; charset=utf-8'], ['Cache-Control', 'no-store'], ...headers],
  })

const fail = (code: string, status: number, params?: Record<string, unknown>) => json({ error: { code, params } }, status)

/** The family object's RPC methods, with their declared (plain JSON) return types. */
type FamilyApi = Pick<FamilyObject, 'whoami' | 'parentSignIn' | 'pair' | 'signOut' | 'state' | 'ledger' | 'history' | 'taskDetail' | 'stats' | 'exportData' | 'importData' | 'verifyLedger' | 'command' | 'ack' | 'setPush' | 'erase' | 'fetch'>

type DirectoryApi = Pick<DirectoryObject, 'registrations' | 'setOpen' | 'familyOf' | 'register' | 'remove' | 'putCode' | 'findCode'>

/**
 * Where the data of other families is kept (JURISDICTION, "eu" in production).
 * It is part of each object's identity: once families exist it cannot change.
 * The local runtime has no jurisdictions and says so; anything else is an error.
 */
function placed<T extends Rpc.DurableObjectBranded>(ns: DurableObjectNamespace<T>, env: Env): DurableObjectNamespace<T> {
  if (!env.JURISDICTION) return ns
  try {
    return ns.jurisdiction(env.JURISDICTION as DurableObjectJurisdiction)
  } catch (e) {
    if (e instanceof Error && e.message.includes('not implemented in workerd')) return ns
    throw e
  }
}

/** The installation's own family (no name), or one that registered by itself. */
const family = (env: Env, name?: string): FamilyApi => {
  const all = env.FAMILY as DurableObjectNamespace<FamilyObject>
  const ns = name ? placed(all, env) : all
  return ns.get(ns.idFromName(name ?? (env.FAMILY_NAME || 'family'))) as unknown as FamilyApi
}
const directory = (env: Env): DirectoryApi => {
  const ns = placed(env.DIRECTORY as DurableObjectNamespace<DirectoryObject>, env)
  return ns.get(ns.idFromName('directory')) as unknown as DirectoryApi
}
const maxFamilies = (env: Env) => Number(env.MAX_FAMILIES) || 0

/** Whether a new family can register, asked at most once a minute by each running Worker. */
let openNow: { at: number; open: boolean } | null = null
async function registrationsOpen(env: Env): Promise<boolean> {
  if (!openNow || Date.now() - openNow.at > 60_000) {
    try {
      const r = await directory(env).registrations(maxFamilies(env))
      openNow = { at: Date.now(), open: r.open && r.families < r.max }
    } catch (e) {
      // Without the directory nobody new registers; the sign-in screen still works.
      console.error('directory unavailable', e instanceof Error ? e.message : 'unknown')
      openNow = { at: Date.now(), open: false }
    }
  }
  return openNow.open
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
      if (path.startsWith('/auth/') && (await tooFast(req, env))) return withSecurity(fail('tooManyRequests', 429))
      if (path.startsWith('/auth/')) return withSecurity(await auth(req, env, path))
      if (path.startsWith('/api/')) {
        if (!sameOrigin(req)) return withSecurity(fail('forbidden', 403))
        if (await tooFast(req, env)) return withSecurity(fail('tooManyRequests', 429))
        return withSecurity(await api(req, env, path))
      }
      return withSecurity(path === '/' ? await home(req, env) : await env.ASSETS.fetch(req))
    } catch (e) {
      console.error('request failed', path, e instanceof Error ? e.message : 'unknown')
      return withSecurity(fail('unexpected', 500))
    }
  },
} satisfies ExportedHandler<Env>

/** A connection asking far more than a family's devices do is refused before any database wakes up. */
async function tooFast(req: Request, env: Env): Promise<boolean> {
  if (!env.REQUESTS) return false
  return !(await env.REQUESTS.limit({ key: await sourceOf(req, env) })).success
}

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
    const name = r.own ? undefined : await directory(env).familyOf(r.sub)
    if (name === null) {
      // Nothing is created yet: the app shows the terms, and only accepting them registers the family.
      const open = await registrationsOpen(env)
      start.hash = open ? '/welcome' : '/start?error=signupsClosed'
      const headers: [string, string][] = [['Location', start.toString()], ['Set-Cookie', clearOAuthState(req)]]
      if (open) headers.push(['Set-Cookie', await signupCookie(req, r.sub, env)])
      return new Response(null, { status: 302, headers })
    }
    const s = await family(env, name).parentSignIn(r.sub, deviceLabel(req, null), langOf(null, req), r.own ? { rebind: env.PARENT_REBIND === 'true' } : { hosted: true })
    if ('error' in s) {
      start.hash = `/start?error=${encodeURIComponent(s.error.code)}`
      return new Response(null, { status: 302, headers: [['Location', start.toString()], ['Set-Cookie', clearOAuthState(req)]] })
    }
    return new Response(null, {
      status: 302,
      headers: [
        ['Location', home.toString()],
        ['Set-Cookie', clearOAuthState(req)],
        ['Set-Cookie', await sessionCookie(req, s.ok.deviceId, name, env)],
      ],
    })
  }

  // The terms were accepted: the family starts here.
  if (path === '/auth/signup' && req.method === 'POST') {
    if (!sameOrigin(req)) return fail('forbidden', 403)
    const sub = await readSignup(req, env)
    if (!sub) return fail('signupExpired', 401)
    const b = await body<{ adult?: boolean; terms?: string; lang?: string }>(req)
    if (b?.adult !== true || b.terms !== TERMS_VERSION) return fail('termsRequired', 400)
    const name = await directory(env).register(sub, TERMS_VERSION, await sourceOf(req, env), maxFamilies(env))
    if ('error' in name) return reply(name)
    const s = await family(env, name.ok).parentSignIn(sub, deviceLabel(req, null), langOf(b.lang, req), { hosted: true })
    if ('error' in s) return fail(s.error.code, s.status)
    return json({ ok: true }, 200, [['Set-Cookie', clearSignup(req)], ['Set-Cookie', await sessionCookie(req, s.ok.deviceId, name.ok, env)]])
  }

  if (path === '/auth/logout' && req.method === 'POST') {
    if (!sameOrigin(req)) return fail('forbidden', 403)
    const s = await readSession(req, env)
    if (s) await family(env, s.f).signOut(s.d)
    return json({ ok: true }, 200, [['Set-Cookie', clearSession(req)]])
  }

  // Local development only (DEV_LOGIN=true in .dev.vars): parent session without Google.
  if (path === '/auth/dev' && req.method === 'POST' && dev(env)) {
    if (!sameOrigin(req)) return fail('forbidden', 403)
    const b = await body<{ lang?: string; label?: string }>(req)
    const s = await family(env).parentSignIn('dev-parent', deviceLabel(req, b?.label), langOf(b?.lang, req))
    if ('error' in s) return fail(s.error.code, s.status)
    return json({ ok: true }, 200, [['Set-Cookie', await sessionCookie(req, s.ok.deviceId, undefined, env)]])
  }

  return fail('notFound', 404)
}

async function api(req: Request, env: Env, path: string): Promise<Response> {
  const url = new URL(req.url)

  // For the landing page: whether to invite people to register.
  if (path === '/api/registrations' && req.method === 'GET') return json({ open: await registrationsOpen(env) })

  // Pairing: the child's installed app has no session yet.
  if (path === '/api/pair' && req.method === 'POST') {
    const b = await body<{ code?: string; label?: string; lang?: string }>(req)
    if (!b || typeof b.code !== 'string' || b.code.length > 40) return fail('badRequest', 400)
    const found = await directory(env).findCode(normaliseCode(b.code), await sourceOf(req, env))
    if ('error' in found) return fail(found.error.code, found.status)
    const name = found.ok || undefined
    const r = await family(env, name).pair(b.code, deviceLabel(req, b.label), langOf(b.lang, req))
    if ('error' in r) return fail(r.error.code, r.status)
    return json({ ok: true }, 200, [['Set-Cookie', await sessionCookie(req, r.ok.deviceId, name, env)]])
  }

  const session = await readSession(req, env)
  const stub = family(env, session?.f)
  const who = session ? await stub.whoami(session.d) : null
  /** The parent of the installation's own family, who decides whether others may register. */
  const owner = who?.role === 'parent' && !session?.f

  if (path === '/api/me' && req.method === 'GET') {
    const me: MeResponse = {
      role: who?.role ?? null,
      pending: who?.pending || undefined,
      dev: dev(env) || undefined,
      vapidPublicKey: env.VAPID_PUBLIC_KEY || undefined,
      owner: owner || undefined,
      hosted: (who && !!session?.f) || undefined,
    }
    if (!who) {
      me.signup = (await readSignup(req, env)) !== null || undefined
      me.open = await registrationsOpen(env)
    }
    // Every start of the app passes here: a cookie for a revoked device is
    // dropped, and one in use is renewed long before it runs out.
    if (session && !who) return json(me, 200, [['Set-Cookie', clearSession(req)]])
    return json(me, 200, session && needsRenewal(session) ? [['Set-Cookie', await sessionCookie(req, session.d, session.f, env)]] : [])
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
    // The device that scans the code has no session: the directory tells which family it belongs to.
    if (b.cmd.type === 'createInvite' && 'ok' in res && res.ok && typeof res.ok.code === 'string') await directory(env).putCode(res.ok.code, session.f ?? '', Number(res.ok.expiresAt))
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
  if (path === '/api/registrations/settings' && owner) {
    if (req.method === 'GET') return json(await directory(env).registrations(maxFamilies(env)))
    if (req.method === 'POST') {
      const b = await body<{ open?: boolean }>(req)
      if (typeof b?.open !== 'boolean') return fail('badRequest', 400)
      openNow = null
      return json(await directory(env).setOpen(b.open, maxFamilies(env)))
    }
  }
  // Erasing the family and its account. The installation's own family is not erased from the app.
  if (path === '/api/account/erase' && req.method === 'POST') {
    const b = await body<{ confirm?: boolean }>(req)
    if (b?.confirm !== true) return fail('badRequest', 400)
    if (!session.f) return fail('forbidden', 403)
    const r = await stub.erase(d)
    if ('error' in r) return reply(r)
    await directory(env).remove(session.f)
    return json({ ok: true }, 200, [['Set-Cookie', clearSession(req)]])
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
