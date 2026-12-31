// The lab: the real Worker, Durable Object, alarms and PWA on this machine,
// with every outbound call answered by simulators. Nothing leaves the computer,
// no account, key or .dev.vars is needed, and it starts empty every time.
//
//   npm run lab            keeps it open for trying things by hand
//   npm run verify         runs every automatic check, the lab ones included
//
// Production code has no test hooks for this: the Worker is the bundle that
// `wrangler deploy` would publish, and only the network around it is replaced.

import { execFileSync } from 'node:child_process'
import { createDecipheriv, createECDH, createHmac, hkdfSync, randomBytes, webcrypto } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare'
import { unstable_readConfig } from 'wrangler'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const b64 = (v) => Buffer.from(v).toString('base64url')

async function vapid() {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const { kty, crv, x, y, d } = await webcrypto.subtle.exportKey('jwk', pair.privateKey)
  return { publicKey: b64(await webcrypto.subtle.exportKey('raw', pair.publicKey)), privateJwk: JSON.stringify({ kty, crv, x, y, d }) }
}

// Below the range the system gives to outgoing connections, and never the same one
// twice here: the installations of one run start side by side.
let lastPort = 20_000 + Math.floor(Math.random() * 8_000)
const freePort = async () => {
  for (;;) {
    const port = ++lastPort
    const free = await new Promise((ok) => {
      const s = createServer()
      s.once('error', () => ok(false))
      s.listen(port, '127.0.0.1', () => s.close(() => ok(true)))
    })
    if (free) return port
  }
}

/** The `_headers` of the build, as Cloudflare applies it: a path, then its headers. */
async function builtHeaders(file) {
  const rules = {}
  let set
  for (const line of (await readFile(file, 'utf8')).split('\n').filter((l) => l.trim() && !l.startsWith('#'))) {
    if (!line.startsWith(' ')) set = (rules[line.trim()] = { set: {} }).set
    else set[line.slice(0, line.indexOf(':')).trim()] = line.slice(line.indexOf(':') + 1).trim()
  }
  return rules
}

/** Builds the PWA and the Worker bundle into a private temporary folder. */
export async function buildLab() {
  const dir = await mkdtemp(join(tmpdir(), 'xkytick-lab-'))
  const run = (bin, args) =>
    execFileSync(process.execPath, [join(ROOT, 'node_modules', bin), ...args], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } })
  try {
    run('vite/bin/vite.js', ['build', '--logLevel', 'error', '--outDir', join(dir, 'dist'), '--emptyOutDir'])
    run('wrangler/bin/wrangler.js', ['deploy', '--dry-run', '--env', '', '--assets', join(dir, 'dist'), '--outdir', join(dir, 'worker')])
  } catch (e) {
    await rm(dir, { recursive: true, force: true })
    throw e
  }
  return { dir, remove: () => rm(dir, { recursive: true, force: true }) }
}

/** A push subscription whose messages the lab can read (the `aesgcm` encoding the push library sends). */
function pushDevice(name) {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  const endpoint = `https://fcm.googleapis.com/fcm/send/lab-${name}`
  return {
    endpoint,
    subscription: { endpoint, keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } },
    open(headers, body) {
      if (headers.get('content-encoding') !== 'aesgcm') throw new Error(`unexpected push encoding: ${headers.get('content-encoding')}`)
      const param = (header, name) => Buffer.from(new RegExp(`(?:^|[;,\\s])${name}=([\\w-]+)`).exec(headers.get(header) ?? '')?.[1] ?? '', 'base64url')
      const salt = param('encryption', 'salt')
      const sender = param('crypto-key', 'dh')
      const size = (k) => Buffer.from([0, k.length])
      const own = ecdh.getPublicKey()
      const context = Buffer.concat([Buffer.from('P-256\0'), size(own), own, size(sender), sender])
      const ikm = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(sender), auth, 'Content-Encoding: auth\0', 32))
      const derive = (label, n) => Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.concat([Buffer.from(`Content-Encoding: ${label}\0`), context]), n))
      const d = createDecipheriv('aes-128-gcm', derive('aesgcm', 16), derive('nonce', 12))
      d.setAuthTag(body.subarray(-16))
      const plain = Buffer.concat([d.update(body.subarray(0, -16)), d.final()])
      return JSON.parse(plain.subarray(2 + plain.readUInt16BE(0)).toString())
    },
  }
}

/**
 * Starts one isolated installation. `devLogin` gives the button that signs in
 * as parent without Google; leave it off to run with the published settings.
 * `disk` keeps the databases in a private folder a test can read.
 */
export async function startLab(build, { port = 0, devLogin = false, limits = false, disk = false } = {}) {
  const config = unstable_readConfig({ config: join(ROOT, 'wrangler.jsonc'), env: '' }, { hideWarnings: true })
  const keys = await vapid()
  const secret = b64(randomBytes(32))
  const devices = new Map()
  const pushes = []
  const blocked = []
  /** What the simulated Google says next; tests change it. */
  const google = { sub: 'lab-google-parent', email: 'parent@example.com', nonce: '' }
  /** Status the simulated push service answers with; tests change it. */
  const push = { status: 201 }

  const outbound = async (req) => {
    const url = new URL(req.url)
    if (url.href === 'https://oauth2.googleapis.com/token' && req.method === 'POST') {
      const claims = { iss: 'https://accounts.google.com', aud: config.vars.GOOGLE_CLIENT_ID, exp: Math.floor(Date.now() / 1000) + 600, nonce: google.nonce, sub: google.sub, email: google.email, email_verified: true }
      return Response.json({ id_token: `lab.${b64(JSON.stringify(claims))}.lab` })
    }
    const device = devices.get(url.href)
    if (device && req.method === 'POST') {
      let message
      try {
        message = device.open(req.headers, Buffer.from(await req.arrayBuffer()))
      } catch (e) {
        blocked.push(`unreadable alert: ${e.message}`)
        return new Response(null, { status: 400 })
      }
      pushes.push({ device: device.name, status: push.status, at: Date.now(), message })
      return new Response(null, { status: push.status })
    }
    blocked.push(url.origin)
    return new Response('blocked by the lab', { status: 502 })
  }

  const listen = port || (await freePort())
  const files = disk ? await mkdtemp(join(tmpdir(), 'xkytick-lab-disk-')) : null
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1',
    port: listen,
    name: config.name,
    modules: [{ type: 'ESModule', path: 'index.js', contents: await readFile(join(build.dir, 'worker/index.js'), 'utf8') }],
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    durableObjects: { FAMILY: { className: 'FamilyObject', useSQLite: true }, DIRECTORY: { className: 'DirectoryObject', useSQLite: true } },
    ...(files && { resourcePersistencePath: files }),
    assets: {
      directory: join(build.dir, 'dist'),
      binding: config.assets.binding,
      run_worker_first: config.assets.run_worker_first,
      routerConfig: { has_user_worker: true },
      assetConfig: { not_found_handling: config.assets.not_found_handling, headers: { version: 2, rules: await builtHeaders(join(build.dir, 'dist/_headers')) } },
    },
    bindings: {
      ...config.vars,
      DEV_LOGIN: String(devLogin),
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_JWK: keys.privateJwk,
      SESSION_SECRET: secret,
      GOOGLE_CLIENT_SECRET: 'lab-only',
      ALLOWED_PARENT_EMAILS: 'parent@example.com',
    },
    // Off by default: the tests ask far more often than people do.
    ...(limits && { ratelimits: { REQUESTS: config.ratelimits[0] } }),
    outboundService: outbound,
  }))
  try {
    await mf.ready
  } catch (e) {
    await mf.dispose().catch(() => undefined) // left running, it would keep the whole run from ending
    throw e
  }
  return {
    url: `http://127.0.0.1:${listen}`,
    google,
    push,
    pushes,
    /** Calls with no simulator and alerts a phone could not read. Must stay empty. */
    blocked,
    /** The session cookie of a device as it is `days` before it runs out. */
    sessionEnding(deviceId, days) {
      const body = b64(JSON.stringify({ d: deviceId, exp: Math.floor(Date.now() / 1000) + days * 86400 }))
      return `xkt_session=${body}.${b64(createHmac('sha256', secret).update(body).digest())}`
    },
    pushDevice(name) {
      const d = { name, ...pushDevice(name) }
      devices.set(d.endpoint, d)
      return d
    },
    files,
    async stop() {
      await mf.dispose()
      if (files) await rm(files, { recursive: true, force: true })
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const build = await buildLab()
  const lab = await startLab(build, { port: Number(process.env.LAB_PORT) || 8797, devLogin: true })
  console.log(`XkyTick lab: ${lab.url}\nEmpty family, fictional data only, nothing leaves this computer. Ctrl+C ends it and deletes its data.`)
  const end = async () => {
    await lab.stop()
    await build.remove()
    process.exit(0)
  }
  process.once('SIGINT', end)
  process.once('SIGTERM', end)
}
