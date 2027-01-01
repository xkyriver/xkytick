// Checks that need the whole system: Google sign-in, alerts driven by real
// alarms, and moving a family to a new installation. Runs in the lab
// (scripts/lab.mjs) with fictional data; takes under a minute.
// Run it with `npm run test:lab` (add `-- update screen` for only those parts),
// or as part of `npm run verify`.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { chromium as engine } from 'playwright-core'
import { SECURITY_HEADERS } from '../src/lib/security.ts'
import { buildLab, startLab } from './lab.mjs'

const TERMS_VERSION = /'(\d{4}-\d\d-\d\d)'/.exec(readFileSync(fileURLToPath(new URL('../src/lib/terms.ts', import.meta.url)), 'utf8'))[1]
const step = (m) => console.log(`• ${m}`)

/** What the security policy stopped in any page of any part. Must stay empty. */
const stopped = []
const chromium = {
  async launch(options) {
    const browser = await engine.launch(options)
    const newContext = browser.newContext.bind(browser)
    browser.unwatchedContext = newContext // for what must be stopped
    browser.newContext = async (o) => {
      const ctx = await newContext(o)
      ctx.on('console', (m) => /Content Security Policy|Permissions policy/i.test(m.text()) && stopped.push(`${m.page()?.url()}: ${m.text()}`))
      return ctx
    }
    return browser
  },
}

/** A device: keeps its session cookie and calls the API like the app does. */
function client(base) {
  let cookie = ''
  const call = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    for (const c of r.headers.getSetCookie()) {
      const [pair] = c.split(';')
      const name = pair.slice(0, pair.indexOf('='))
      cookie = [...cookie.split('; ').filter((x) => x && !x.startsWith(`${name}=`)), ...(/Max-Age=0/.test(c) ? [] : [pair])].join('; ')
    }
    return r
  }
  const read = async (path) => (await call('GET', path)).json()
  return {
    call,
    read,
    cookie: () => cookie,
    async cmd(cmd) {
      const r = await (await call('POST', '/api/commands', { key: crypto.randomUUID(), cmd })).json()
      assert.ok(!r.error, `${cmd.type}: ${JSON.stringify(r.error)}`)
      return r.ok
    },
  }
}

async function until(what, fn, ms = 10_000) {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error(`timed out waiting for: ${what}`)
    await new Promise((r) => setTimeout(r, 200))
  }
}

/** The real sign-in flow, with the simulated Google answering the Worker. */
async function googleSignIn(lab, who, { state } = {}) {
  const go = new URL((await who.call('GET', '/auth/login')).headers.get('Location'))
  assert.equal(go.origin, 'https://accounts.google.com')
  assert.equal(go.searchParams.get('redirect_uri'), `${lab.url}/auth/callback`)
  lab.google.nonce = go.searchParams.get('nonce')
  const r = await who.call('GET', `/auth/callback?code=lab&state=${state ?? go.searchParams.get('state')}`)
  assert.equal(r.status, 302)
  return new URL(r.headers.get('Location')).hash
}

/** Gives a browser profile the session of an API client. */
/** The longest wait for something on screen. Every part runs at once, and a busy computer can take long to open a page. */
const PATIENCE = 25_000

const signedInAs = (ctx, lab, who) =>
  ctx.addCookies(who.cookie().split('; ').map((c) => ({ name: c.slice(0, c.indexOf('=')), value: c.slice(c.indexOf('=') + 1), url: lab.url })))

async function pairChild(parent, base, guardian, opening) {
  const { childId } = await parent.cmd({ type: 'createChild', guardian, opening })
  const { code } = await parent.cmd({ type: 'createInvite', childId })
  const child = client(base)
  assert.equal((await child.call('POST', '/api/pair', { code, lang: 'pt-PT' })).status, 200)
  const device = (await parent.read('/api/state')).devices.find((d) => d.childId === childId)
  await parent.cmd({ type: 'confirmDevice', deviceId: device.id })
  return { child, childId, deviceId: device.id }
}

const balance = async (who, id) => (await who.read('/api/state')).children.find((c) => c.id === id).balance

/** Runs one part in installations of its own, and checks nothing left the computer. */
async function part(build, count, run, options) {
  const started = await Promise.allSettled(Array.from({ length: count }, () => startLab(build, options))) // published settings: no local sign-in
  const labs = started.flatMap((l) => (l.status === 'fulfilled' ? [l.value] : []))
  try {
    for (const l of started) if (l.status === 'rejected') throw l.reason
    await run(...labs)
    assert.deepEqual(labs.flatMap((l) => l.blocked), [], 'the Worker made a call the lab does not know')
    assert.deepEqual(stopped, [], 'the security policy stopped something the app uses')
  } finally {
    await Promise.all(labs.map((l) => l.stop()))
  }
}

const signInPart = (build) =>
  part(build, 1, async (lab) => {
    step('Google sign-in with the published settings; the local sign-in does not exist')
    const parent = client(lab.url)
    assert.equal((await parent.call('POST', '/auth/dev', {})).status, 404)
    assert.match(await googleSignIn(lab, parent, { state: 'forged' }), /error=state/)
    assert.equal((await parent.read('/api/me')).role, null)
    lab.google.email = 'stranger@example.com'
    assert.match(await googleSignIn(lab, client(lab.url)), /error=signupsClosed/)
    lab.google.email = 'parent@example.com'
    assert.equal(await googleSignIn(lab, parent), '')
    assert.equal((await parent.read('/api/me')).role, 'parent')
    lab.google.sub = 'another-google-account'
    assert.match(await googleSignIn(lab, client(lab.url)), /error=notAuthorized/)
    lab.google.sub = 'lab-google-parent'
  })

const alertsPart = (build) =>
  part(build, 1, async (lab) => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      step('alerts: start, 30 s, time up and tap reach the right device, on real alarms')
      const { child, childId, deviceId } = await pairChild(parent, lab.url, 'zaruk', 5)
      const phone = lab.pushDevice('child')
      const desk = lab.pushDevice('parent')
      assert.equal((await child.call('POST', '/api/push', { subscription: phone.subscription })).status, 200)
      assert.equal((await parent.call('POST', '/api/push', { subscription: desk.subscription })).status, 200)
      const { taskId } = await parent.cmd({ type: 'startTask', childId, task: { name: 'Brush teeth', durationMs: 40_000, value: 2 } })
      const got = (device, kind) => lab.pushes.find((p) => p.device === device && p.message.kind === kind)
      const start = await until('start alert', () => got('child', 'start'))
      assert.ok(!JSON.stringify(start.message).includes('Brush teeth'), 'the lock screen must not name the task')

      step('the service worker shows the alert and confirms receipt')
      const ctx = await browser.newContext({ locale: 'pt-PT' })
      await ctx.grantPermissions(['notifications'], { origin: lab.url })
      await signedInAs(ctx, lab, child)
      const page = await ctx.newPage()
      const cdp = await ctx.newCDPSession(page)
      let registrationId = ''
      cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
        for (const r of e.registrations) if (r.scopeURL.startsWith(lab.url)) registrationId = r.registrationId
      })
      await cdp.send('ServiceWorker.enable')
      await page.goto(lab.url)
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
      await until('service worker registration', () => registrationId)
      // A headless browser does not list notifications, so note what the worker asks the system to show.
      const worker = ctx.serviceWorkers()[0]
      await worker.evaluate(() => {
        globalThis.labShown = []
        const show = self.registration.showNotification.bind(self.registration)
        self.registration.showNotification = (title, options) => {
          globalThis.labShown.push(options.body)
          return show(title, options)
        }
      })
      const acked = page.context().waitForEvent('request', { predicate: (r) => r.url().endsWith('/api/ack') && (r.postData() ?? '').includes(start.message.deliveryId), timeout: 10_000 })
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: lab.url, registrationId, data: JSON.stringify(start.message) })
      assert.equal((await (await acked).response()).status(), 200)
      const shown = await worker.evaluate(() => globalThis.labShown)
      assert.deepEqual(shown, [start.message.body])

      const warn = await until('30 s alert', () => got('child', 'warn30'), 45_000)
      const up = await until('time-up alert', () => got('child', 'timeUpChild'), 45_000)
      await until('time-up alert for the parent', () => got('parent', 'checkTaskParent'))
      const early = up.at - warn.at
      assert.ok(early > 25_000 && early < 35_000, `the 30 s alert came ${early} ms before the end`)
      assert.ok(!got('parent', 'warn30') && !got('child', 'checkTaskParent'), 'alerts reached the wrong person')

      step('time up never touches the balance; only the parent’s decision does')
      assert.equal(await balance(parent, childId), 5)
      await page.getByRole('button', { name: 'Já terminei!' }).click()
      await until('tap alert for the parent', () => got('parent', 'declared'))
      assert.equal(await balance(parent, childId), 5)
      assert.equal(lab.pushes.length, new Set(lab.pushes.map((p) => p.message.deliveryId)).size, 'an alert was sent twice')

      step('an expired subscription is dropped and the parent can see it')
      lab.push.status = 410
      await parent.cmd({ type: 'cancel', taskId, version: (await parent.read('/api/state')).children[0].active.version })
      await until('expired subscription', async () => (await parent.read('/api/state')).devices.find((d) => d.id === deviceId)?.push !== 'on')
      lab.push.status = 201
    } finally {
      await browser.close()
    }
  })

const restorePart = (build) =>
  part(build, 2, async (lab, other) => {
    const parent = client(lab.url)
    await googleSignIn(lab, parent)
    const { childId } = await pairChild(parent, lab.url, 'mirelva', 5)
    step('export and restore into a new installation keep the balance and the history')
    await parent.cmd({ type: 'startTask', childId, task: { name: 'Get dressed', durationMs: 300_000, value: 2 } })
    const copy = await parent.read('/api/export')
    const newParent = client(other.url)
    assert.equal(await googleSignIn(other, newParent), '')
    assert.equal((await newParent.call('POST', '/api/import', copy)).status, 200)
    assert.equal(await balance(newParent, childId), 5)
    const ledger = (who) => who.read(`/api/ledger?child=${childId}`)
    assert.deepEqual((await ledger(newParent)).rows, (await ledger(parent)).rows)
    assert.equal((await newParent.read('/api/state')).children[0].active.name, 'Get dressed')
    assert.notEqual((await newParent.call('POST', '/api/import', copy)).status, 200, 'a restore over a live family must be refused')

    step('a registered family that lost everything comes back from the database of an earlier moment')
    const terms = { adult: true, terms: TERMS_VERSION, lang: 'pt-PT' }
    assert.equal((await parent.call('POST', '/api/registrations/settings', { open: true })).status, 200)
    const register = async () => {
      const who = client(lab.url)
      Object.assign(lab.google, { sub: 'lab-google-ana', email: 'ana@example.com' })
      assert.equal(await googleSignIn(lab, who), '#/welcome')
      assert.equal((await who.call('POST', '/auth/signup', terms)).status, 200)
      return who
    }
    const ana = await register()
    const kid = await pairChild(ana, lab.url, 'zaruk', 5)
    await ana.cmd({ type: 'adjust', childId: kid.childId, delta: 4, note: '' })
    const before = await ana.read(`/api/ledger?child=${kid.childId}`)
    const code = (await ana.read('/api/me')).family
    assert.match(code, /^f_[0-9a-f]{32}$/)
    assert.deepEqual([(await parent.read('/api/me')).family, (await kid.child.read('/api/me')).family], ['family', undefined])

    // What Cloudflare gives for that moment: the family's own file, as the runtime writes it.
    const taken = await mkdtemp(join(tmpdir(), 'xkytick-taken-'))
    try {
      const all = (await readdir(lab.files, { recursive: true })).filter((f) => f.endsWith('.sqlite'))
      let found = 0
      for (const f of all) {
        const at = join(taken, 'family.sqlite')
        const db = new DatabaseSync(join(lab.files, f), { readOnly: true })
        try {
          if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'children'").get() || !db.prepare('SELECT 1 FROM children WHERE id = ?').get(kid.childId)) continue
          db.prepare('VACUUM INTO ?').run(at)
          found++
        } finally {
          db.close()
        }
      }
      assert.equal(found, 1, 'the family should be in one database only')
      assert.equal((await ana.call('POST', '/api/account/erase', { confirm: true })).status, 200)
      assert.equal((await kid.child.read('/api/me')).role, null)

      const out = join(taken, 'copy.json')
      const recover = () => execFileSync(process.execPath, ['scripts/recover.mjs', join(taken, 'family.sqlite'), out], { encoding: 'utf8', stdio: 'pipe' })
      assert.match(recover(), /Child zaruk: 9 points/)
      assert.equal((await stat(out)).mode & 0o777, 0o600)
      assert.throws(recover, /EEXIST/, 'the tool wrote over another file')

      const back = await register()
      assert.equal((await back.call('POST', '/api/import', JSON.parse(await readFile(out, 'utf8')))).status, 200)
      assert.equal(await balance(back, kid.childId), 9)
      assert.deepEqual((await back.read(`/api/ledger?child=${kid.childId}`)).rows, before.rows)
      assert.ok((await back.read('/api/verify')).every((x) => x.ok))
      assert.equal((await kid.child.read('/api/me')).role, null, 'an old session came back with the data')
      assert.equal((await parent.read('/api/state')).children[0].id, childId, 'another family was touched')
    } finally {
      await rm(taken, { recursive: true, force: true })
    }
  }, { disk: true })

const sessionPart = (build) =>
  part(build, 1, async (lab) => {
    step('a session in use is renewed, so the child’s phone is never signed out by time')
    const parent = client(lab.url)
    await googleSignIn(lab, parent)
    const { deviceId } = await pairChild(parent, lab.url, 'nevira', 0)
    const me = (cookie) => fetch(`${lab.url}/api/me`, { headers: { Cookie: cookie } })
    const renewed = (r) => r.headers.getSetCookie().find((c) => /^xkt_session=[^;]/.test(c))
    const fresh = await me(lab.sessionEnding(deviceId, 179))
    assert.equal((await fresh.json()).role, 'child')
    assert.equal(renewed(fresh), undefined, 'a recent session needs no new cookie')
    const cookie = renewed(await me(lab.sessionEnding(deviceId, 5)))
    assert.ok(cookie, 'a session near its end was not renewed')
    assert.match(cookie, /Max-Age=15552000;.*HttpOnly/)
    assert.equal((await (await me(cookie.split(';')[0])).json()).role, 'child')
    assert.equal((await (await me(lab.sessionEnding(deviceId, -1))).json()).role, null, 'an ended session must stay ended')
    await parent.cmd({ type: 'revokeDevice', deviceId })
    const revoked = await me(lab.sessionEnding(deviceId, 5))
    assert.equal((await revoked.json()).role, null)
    assert.equal(renewed(revoked), undefined, 'a revoked device must not be renewed')
  })

const screenPart = (build) =>
  part(build, 1, async (lab) => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child, childId } = await pairChild(parent, lab.url, 'onduri', 5)
      const open = async (who, path) => {
        const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 } })
        await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        // A screen lock like the system's (asynchronous), and a handle on the app's audio.
        await page.addInitScript(() => {
          window.labLocks = new Set()
          window.labAudio = []
          const pause = () => new Promise((r) => setTimeout(r, 5))
          const request = async () => {
            await pause()
            const l = new EventTarget()
            l.release = async () => {
              await pause()
              window.labLocks.delete(l)
              l.dispatchEvent(new Event('release'))
            }
            window.labLocks.add(l)
            return l
          }
          Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
          const Audio = window.AudioContext
          window.AudioContext = class extends Audio {
            constructor() {
              super()
              window.labAudio.push(this)
            }
          }
        })
        await page.goto(lab.url + path)
        return page
      }
      const [phone, desk] = await Promise.all([open(child, '/'), open(parent, '/#/agenda')])
      const failures = []
      const expect = async (what, fn) => {
        await until(what, fn, 3000).catch((e) => failures.push(e.message))
      }

      step('the screen stays on through the whole task, whatever else changes')
      const locks = () => phone.evaluate(() => window.labLocks.size)
      const { taskId } = await parent.cmd({ type: 'startTask', childId, task: { name: 'Brush teeth', durationMs: 600_000, value: 2 } })
      await phone.getByRole('heading', { name: 'Lavar os dentes' }).waitFor()
      await expect('screen lock at the start', async () => (await locks()) === 1)
      const held = []
      for (let i = 0; i < 4; i++) {
        await parent.cmd({ type: 'setLang', lang: 'pt-PT' }) // a change that has nothing to do with the task
        await new Promise((r) => setTimeout(r, 300))
        held.push(await locks())
      }
      if (held.some((n) => n !== 1)) failures.push(`screen locks held after each unrelated change: ${held}`)
      // The system drops the lock when the app is hidden; coming back must take it again.
      await phone.evaluate(async () => {
        const visibility = (v) => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: v })
          document.dispatchEvent(new Event('visibilitychange'))
        }
        visibility('hidden')
        for (const l of [...window.labLocks]) await l.release()
        visibility('visible')
      })
      await expect('screen lock after coming back to the app', async () => (await locks()) === 1)

      step('the sound button returns when something interrupts the audio')
      const button = phone.locator('.sound-cta')
      await button.click()
      await expect('sound on, button gone', async () => (await button.count()) === 0)
      await phone.evaluate(() => Promise.all(window.labAudio.map((a) => a.suspend())))
      await expect('sound button after the interruption', async () => (await button.count()) === 1)
      if (await button.count()) {
        await button.click()
        await expect('sound on again', async () => (await button.count()) === 0)
      }
      await phone.evaluate(() => Promise.all(window.labAudio.map((a) => a.suspend())))
      await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await expect('sound back by itself on return', async () => phone.evaluate(() => window.labAudio.every((a) => a.state === 'running')))

      const version = (await parent.read('/api/state')).children[0].active.version
      await parent.cmd({ type: 'cancel', taskId, version })
      await expect('screen lock released after the task', async () => (await locks()) === 0)

      step('the empty schedule points to a routine form only when there is one')
      await desk.getByRole('heading', { name: 'Agenda', exact: true }).waitFor()
      for (const r of (await parent.read('/api/state')).routines) await parent.cmd({ type: 'archiveRoutine', id: r.id })
      await until('the routine form gone', async () => (await desk.getByRole('heading', { name: 'Agendar uma rotina' }).count()) === 0)
      if (await desk.getByText('agenda uma rotina abaixo').count()) failures.push('the schedule mentions a routine form that is not there')
      await desk.getByText('Nada agendado.', { exact: false }).waitFor()
      assert.deepEqual(failures, [])
    } finally {
      await browser.close()
    }
  })

const updatePart = (build) =>
  part(build, 1, async (lab) => {
    step('a newer version offers a button, and a child in a task is not interrupted')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child, childId } = await pairChild(parent, lab.url, 'brumor', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const answer = await fetch(`${lab.url}/version.json`)
      const { entry, version: named, build: built } = await answer.json()
      assert.equal(answer.headers.get('Cache-Control'), 'no-store')
      assert.ok(named === JSON.parse(readFileSync('package.json', 'utf8')).version && built, 'version.json does not name the version')
      assert.ok((await (await fetch(`${lab.url}/app/`)).text()).includes(entry), 'version.json does not name the published script')
      let published = entry
      const open = async (who) => {
        const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, serviceWorkers: 'block' })
        await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        await page.route('**/version.json', (r) => r.fulfill({ json: { entry: published } }))
        const checked = page.waitForResponse('**/version.json')
        await page.goto(lab.url)
        await checked
        return page
      }
      const [phone, desk] = await Promise.all([open(child), open(parent)])
      const button = (page) => page.getByRole('button', { name: 'Atualizar' })
      const back = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await phone.getByRole('heading', { name: /^Olá/ }).waitFor()
      await desk.getByRole('heading', { name: 'Iniciar ou agendar tarefa' }).waitFor()
      assert.equal((await button(phone).count()) + (await button(desk).count()), 0, 'the current version offered an update')

      await parent.cmd({ type: 'startTask', childId, task: { name: 'Brush teeth', durationMs: 600_000, value: 2 } })
      await phone.getByRole('heading', { name: 'Lavar os dentes' }).waitFor()
      published = '/assets/index-newer.js'
      const seen = phone.waitForResponse('**/version.json')
      await Promise.all([back(phone), back(desk)])
      await seen
      await button(desk).waitFor()
      await phone.waitForTimeout(500)
      assert.equal(await button(phone).count(), 0, 'the update interrupted a task')
      await desk.getByRole('button', { name: 'Agora não' }).click()
      assert.equal(await button(desk).count(), 0)
      const { version, id } = (await parent.read('/api/state')).children[0].active
      await parent.cmd({ type: 'cancel', taskId: id, version })
      await button(phone).waitFor()
      if (process.env.LAB_SHOTS) await phone.screenshot({ path: `${process.env.LAB_SHOTS}/update.png` })

      published = entry
      const reloaded = phone.waitForEvent('load')
      await button(phone).click()
      await reloaded
      await phone.getByRole('heading', { name: /^Olá/ }).waitFor()
      assert.equal(await button(phone).count(), 0, 'the button stayed after updating')
    } finally {
      await browser.close()
    }
  })

/** The parts share nothing, so they run together: the alert one waits for real alarms. */
const layoutPart = (build) =>
  part(build, 1, async (lab) => {
    step('no screen is wider than a narrow phone, and messages do not follow the parent around')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child, childId } = await pairChild(parent, lab.url, 'mirelva', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const { taskId } = await parent.cmd({ type: 'startTask', childId, task: { name: 'Escolher a roupa de amanhã', durationMs: 600_000, value: 2 } })
      const { version } = (await parent.read('/api/state')).children[0].active
      await parent.cmd({ type: 'evaluate', taskId, version, decision: 'approve', note: '', expectedPoints: 2 })
      const failures = []
      const open = async (who) => {
        const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 360, height: 740 } })
        await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        await page.goto(lab.url)
        return page
      }
      const [phone, desk] = await Promise.all([open(child), open(parent)])
      const visit = async (page, who, routes) => {
        for (const [route, ready] of routes) {
          await page.evaluate((h) => (location.hash = h), `#${route}`)
          await page.getByText(ready, { exact: false }).first().waitFor()
          const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
          if (extra > 0) failures.push(`${who} ${route} is ${extra} px too wide`)
          // The problem report is the one place to write: it leaves only by the parent's own email.
          if (route !== '/settings/report' && (await page.locator('textarea, input:not([type]), input[type=text], [contenteditable]').count())) failures.push(`${who} ${route} has a field for free text`)
          const outside = await page.evaluate(() =>
            [...document.querySelectorAll('.card')].flatMap((card) => {
              const edge = card.getBoundingClientRect().right
              return [...card.querySelectorAll('table, input, select, button')].filter((e) => e.getBoundingClientRect().right > edge).map((e) => e.id || e.textContent.trim().slice(0, 20))
            }),
          )
          if (outside.length) failures.push(`${who} ${route} has parts outside their card: ${outside.join(', ')}`)
          if (process.env.LAB_SHOTS) await page.screenshot({ path: `${process.env.LAB_SHOTS}/${who}-${route.slice(1) || 'home'}.png`, fullPage: true })
        }
      }

      const message = desk.getByText('Fazer a cama: em uso.')
      await desk.evaluate(() => (location.hash = '#/library'))
      await desk.getByRole('region', { name: 'Tarefas' }).getByRole('button', { name: 'Por usar' }).click()
      await desk.getByText('Quarto e brinquedos').click()
      await desk.getByRole('button', { name: 'Usar: Fazer a cama' }).click()
      await message.waitFor()
      await desk.evaluate(() => (location.hash = '#/agenda'))
      await desk.getByRole('heading', { name: 'Agendar uma rotina', exact: false }).waitFor()
      if (await message.count()) failures.push('a message from the Library followed to the Schedule')
      if ((await desk.getByRole('button', { name: 'Agendar', exact: true }).count()) !== 1) failures.push('the schedule button does not say “Agendar”')

      await Promise.all([
        visit(phone, 'child', [['/', 'Olá,'], ['/history', 'Saldo inicial'], ['/progress', 'Últimos 7 dias'], ['/theme', 'Dinossauros'], ['/exchange', 'Cada ponto vale'], ['/settings', 'XkyTick 0.']]),
        visit(desk, 'parent', [['/', 'Última avaliação'], ['/library', 'O que tirares passa'], ['/agenda', 'Nada agendado'], ['/ledger', 'Dar ou tirar pontos'], ['/progress', 'Dia a dia'], ['/settings', 'Este aparelho'], ['/settings/children', 'Emparelhar'], ['/settings/devices', 'Browser'], ['/settings/points', 'Acumular sempre'], ['/settings/exchange', 'Minutos por cada ponto'], ['/settings/reminders', 'Faltam 30 segundos'], ['/settings/alerts', 'Testar som'], ['/settings/data', 'Verificar saldos'], ['/settings/about', 'Feito por xkyriver em xion'], ['/settings/news', 'Novidades'], ['/settings/report', 'Incluir detalhes']]),
      ])

      await desk.getByRole('link', { name: 'XkyTick', exact: true }).click()
      await desk.getByText('Última avaliação', { exact: false }).first().waitFor()

      // A confirmation also leaves by itself, on the same screen.
      await desk.evaluate(() => (location.hash = '#/ledger'))
      await desk.getByLabel('Pontos', { exact: true }).fill('1')
      await desk.getByRole('button', { name: /Dar/ }).click()
      const given = desk.locator('.banner[role=status]')
      await given.waitFor()
      await until('confirmation gone', async () => (await given.count()) === 0, 8000).catch((e) => failures.push(e.message))
      assert.deepEqual(failures, [])
    } finally {
      await browser.close()
    }
  })

const oneTapPart = (build) =>
  part(build, 1, async (lab) => {
    step('the parent starts a saved task and reviews it with one tap each')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child, childId } = await pairChild(parent, lab.url, 'rebito', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const teeth = { name: 'Lavar os dentes', durationMs: 180_000, value: 1 }
      const dress = { name: 'Vestir', durationMs: 300_000, value: 2 }
      await parent.cmd({ type: 'saveTemplate', ...dress })
      await parent.cmd({ type: 'saveRoutine', name: 'Antes da escola', steps: [teeth, dress] })
      const now = async () => (await parent.read('/api/state')).children[0]
      const tapDone = async (delay = 0) => {
        const { active } = await now()
        await child.cmd({ type: 'declare', taskId: active.id, attempt: active.attempt, declarationId: crypto.randomUUID(), tapAt: Date.now() - delay, delayMs: 0, round: active.round })
      }
      const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 360, height: 740 } })
      await signedInAs(ctx, lab, parent)
      const page = await ctx.newPage()
      page.setDefaultTimeout(PATIENCE)
      await page.goto(lab.url)
      const button = (name) => page.getByRole('button', { name })
      const shot = (n) => (process.env.LAB_SHOTS ? page.screenshot({ path: `${process.env.LAB_SHOTS}/tap-${n}.png`, fullPage: true }) : null)
      const fits = async (what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is wider than the phone`)

      await button(/▶ 👕 Vestir/).waitFor()
      await shot('idle')
      await fits('the start list')
      await button(/▶ 👕 Vestir/).click()
      await until('the saved task running', async () => (await now()).active?.state === 'running')
      const started = (await now()).active
      assert.deepEqual([started.name, started.durationMs, started.value], [dress.name, dress.durationMs, dress.value])
      assert.ok(await button(/▶ 👕 Vestir/).isDisabled(), 'a second task could be started over the first')
      assert.equal(await button(/Aprovar/).count(), 0, 'one-tap review before the child told')

      // The tap arrives while the parent is about to press something else there.
      // Pressed from inside the page, so that a busy computer cannot delay it past the guard.
      await page.evaluate(() => {
        const watch = new MutationObserver(() => {
          const approve = [...document.querySelectorAll('button')].find((b) => /Aprovar/.test(b.textContent ?? ''))
          if (!approve) return
          watch.disconnect()
          approve.click()
          window.pressedAtOnce = true
        })
        watch.observe(document.body, { childList: true, subtree: true })
      })
      await tapDone()
      await button(/Aprovar/).waitFor()
      await page.waitForFunction(() => window.pressedAtOnce)
      await page.waitForTimeout(300)
      assert.equal((await now()).balance, 5, 'a press at the moment the buttons appeared decided the task')
      await page.waitForTimeout(800)
      await shot('review')
      await fits('the one-tap review')
      await page.getByText('Juntar uma nota').click()
      await page.getByLabel('Nota para a criança', { exact: false }).selectOption({ label: 'Boa!' })
      await button(/Aprovar/).click()
      await page.getByText('Vestir: aprovada, +2.').waitFor()
      const after = await now()
      assert.deepEqual([after.balance, after.active, after.lastResult.note], [7, null, 'Boa!'])

      step('in a routine one tap also starts the next step; rejecting works the same')
      await button(/Antes da escola/).click()
      await page.locator('.preview').getByText('Lavar os dentes').waitFor()
      assert.equal(await page.locator('.preview li').count(), 2)
      assert.equal((await now()).active, null, 'opening the preview started the routine')
      await shot('routine')
      await fits('the routine preview')
      await button(/Iniciar rotina/).click()
      await until('first step', async () => (await now()).active?.name === teeth.name)
      await tapDone()
      await button(/Rejeitar/).waitFor()
      await page.waitForTimeout(800)
      await button(/Rejeitar/).click()
      await until('next step running', async () => (await now()).active?.name === dress.name)
      assert.equal((await now()).balance, 6)

      step('an uncertain time still needs the full review')
      await until('some time on the clock', async () => Date.now() - (await now()).active.startedAt > 7000)
      await tapDone(6500)
      await button('Avaliar agora').waitFor()
      assert.equal((await now()).active.declaration.confidence, 'uncertain')
      assert.equal(await button(/Aprovar/).count(), 0)
    } finally {
      await browser.close()
    }
  })

const childPart = (build) =>
  part(build, 1, async (lab) => {
    step('the child opens on an overview, a task takes the screen alone, and the theme stays')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child, childId } = await pairChild(parent, lab.url, 'oruna', 5)
      const steps = [['Pequeno-almoço', '🥣'], ['Lavar os dentes', '🪥'], ['Vestir', '👕'], ['Preparar a mochila', '🎒']].map(([name]) => ({ name, durationMs: 300_000, value: 2 }))
      const { routineId } = await parent.cmd({ type: 'saveRoutine', name: 'Manhã', steps })
      const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 } })
      await signedInAs(ctx, lab, child)
      const page = await ctx.newPage()
      page.setDefaultTimeout(PATIENCE)
      const wrong = []
      page.on('pageerror', (e) => wrong.push(e.message))
      await page.goto(lab.url)
      const button = (name) => page.getByRole('button', { name })
      const shot = async (n) => (process.env.LAB_SHOTS ? page.screenshot({ path: `${process.env.LAB_SHOTS}/c-${n}.png` }) : null)

      await page.getByRole('heading', { name: 'Olá, Oruna!' }).waitFor()
      await page.getByRole('button', { name: 'O meu guardião: Oruna' }).click()
      await page.getByText('Oruna leva uma lanterna', { exact: false }).waitFor()
      assert.equal(await page.locator('.guardian svg').count(), 9, 'a guardian has no drawing')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the guardian’s page is wider than the phone')
      if (process.env.LAB_SHOTS) await page.screenshot({ path: `${process.env.LAB_SHOTS}/c-guardian.png`, fullPage: true })
      await page.getByRole('button', { name: 'Voltar' }).click()
      await page.getByText('Nada marcado. Aproveita!').waitFor()
      await shot('empty')

      await button('Temas').click()
      await page.getByRole('radio', { name: 'Mar' }).click()
      await shot('themes')
      await page.goto(lab.url)
      await page.reload()
      await page.locator('.world[data-theme=sea]').waitFor()

      // An anime theme is chosen the same way; every theme has its picture and its name.
      await button('Temas').click()
      await page.getByRole('heading', { name: 'Anime', exact: true }).waitFor()
      assert.equal(await page.getByRole('radio').count(), 11)
      assert.equal(await page.locator('[role=radio] svg').count(), 11)
      await page.getByRole('radio', { name: 'Eclipse' }).click()
      const dark = await page.locator('.head').evaluate((e) => {
        const light = (c) => {
          const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const [ink, card] = [light(getComputedStyle(e.querySelector('h1')).color), light(getComputedStyle(e).backgroundColor)]
        return { card, contrast: (ink + 0.05) / (card + 0.05) }
      })
      assert.ok(dark.card < 0.05 && dark.contrast > 7, `the dark theme is not readable: ${JSON.stringify(dark)}`)
      await page.getByRole('radio', { name: 'Ninja' }).click()
      await page.locator('.world[data-theme=ninja]').waitFor()
      if (process.env.LAB_SHOTS) await page.getByRole('radio', { name: 'Portal' }).click()
      if (process.env.LAB_SHOTS) await page.screenshot({ path: `${process.env.LAB_SHOTS}/c-picker.png`, fullPage: true })
      await page.getByRole('radio', { name: 'Mar' }).click()
      await button('Voltar').click()

      const review = async (decision, points, note = '', next = false) => {
        const { active } = (await parent.read('/api/state')).children[0]
        await parent.cmd({ type: 'evaluate', taskId: active.id, version: active.version, decision, note, expectedPoints: points, next })
      }
      await parent.cmd({ type: 'startRoutine', childId, routineId })
      await page.getByRole('heading', { name: 'Pequeno-almoço' }).waitFor()
      for (const name of ['Histórico', 'Progresso', 'Temas', 'Avisos']) assert.equal(await button(name).count(), 0, `${name} is on screen during a task`)
      await review('approve', 2, '', true)
      await page.getByRole('heading', { name: 'Lavar os dentes' }).waitFor()
      assert.deepEqual([await page.locator('.steps li').count(), await page.locator('.steps .past').count()], [4, 1])
      const sizes = await page.locator('.steps li').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().height)))
      assert.deepEqual(new Set(sizes).size, 1, `routine steps differ in height: ${sizes}`)
      assert.ok((await button('Já terminei!').evaluate((e) => e.getBoundingClientRect().bottom)) <= 734, 'the button to finish is below the first screen')
      await shot('task')

      // The card wears each theme's color, and every state of the time stays readable on it.
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme })
        const poor = await page.evaluate(() => {
          const lum = (c) => {
            const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const world = document.querySelector('.world')
          const card = document.querySelector('.task')
          const [was, theme, cls] = [world.className, world.dataset.theme, card.className]
          const out = []
          for (const name of ['space', 'sea', 'forest', 'dinos', 'plain', 'ninja', 'sakura', 'mecha', 'portal', 'eclipse', 'storm']) {
            world.dataset.theme = name
            world.classList.toggle('night', ['portal', 'eclipse', 'storm'].includes(name))
            const probe = document.createElement('i')
            probe.style.color = 'var(--card)'
            world.append(probe)
            const theirs = getComputedStyle(probe).color
            probe.remove()
            for (const band of ['green', 'yellow', 'red', 'late']) {
              card.className = cls.replace(/band-\w+/, `band-${band}`)
              const s = getComputedStyle(card)
              const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x)
              if (s.backgroundColor !== theirs || (a + 0.05) / (b + 0.05) < 4.5) out.push(`${name} ${band} ${s.color} on ${s.backgroundColor}`)
            }
          }
          world.className = was
          world.dataset.theme = theme
          card.className = cls
          return out
        })
        assert.deepEqual(poor, [], `the task card in ${colorScheme} mode`)
        if (process.env.LAB_SHOTS)
          for (const [name, band] of [['ninja', 'green'], ['ninja', 'yellow'], ['ninja', 'red'], ['sea', 'green']]) {
            const restore = await page.evaluate(([n, b]) => {
              const [w, c] = [document.querySelector('.world'), document.querySelector('.task')]
              const was = [w.dataset.theme, c.className]
              w.dataset.theme = n
              c.className = c.className.replace(/band-\w+/, `band-${b}`)
              return was
            }, [name, band])
            await shot(`card-${name}-${band}-${colorScheme}`)
            await page.evaluate(([n, c]) => {
              document.querySelector('.world').dataset.theme = n
              document.querySelector('.task').className = c
            }, restore)
          }
      }
      await page.emulateMedia({ colorScheme: null })

      // After telling the parent the child may leave the card, look around and come back.
      const home = () => button('Voltar ao início')
      assert.equal(await home().count(), 0, 'a running task can be left')
      await button('Já terminei!').click()
      await home().click()
      await page.getByRole('heading', { name: 'Olá, Oruna!' }).waitFor()
      await page.locator('.stage').waitFor()
      const low = await page.locator('.doors').evaluate((e) => e.getBoundingClientRect().bottom)
      assert.ok(low <= 734, `the overview with a task to check needs scrolling on an iPhone X (${Math.round(low)} px)`)
      await shot('waiting')
      await button(/Lavar os dentes.*Os teus pais vão verificar/).click()
      await home().waitFor()
      await shot('told')
      await home().click()
      await button('Histórico').click()
      await page.getByRole('heading', { name: 'Histórico' }).waitFor()
      // Given back while the child is on another screen: the task takes the screen again.
      const back = (await parent.read('/api/state')).children[0].active
      await parent.cmd({ type: 'returnTask', taskId: back.id, version: back.version })
      await button('Já terminei!').waitFor()
      await button('Já terminei!').click()
      await home().click()
      await page.getByRole('heading', { name: 'Olá, Oruna!' }).waitFor()

      await review('approve', 2, 'Ficou muito bem feito.')
      await page.getByText('A lua sorriu para ti!').waitFor()
      await page.getByText('Ficou muito bem feito.', { exact: false }).waitFor()
      await page.getByText('+2', { exact: true }).waitFor()
      await page.getByText('Feitas hoje: 2').waitFor()
      await page.getByText('Vestir. Os teus pais iniciam-na.').waitFor()
      const bottom = await page.locator('.doors').evaluate((e) => e.getBoundingClientRect().bottom)
      assert.ok(bottom <= 812, `the overview needs scrolling on an iPhone X (${Math.round(bottom)} px)`)
      await shot('good')

      // Characters stay in sight: whole, below the notch, with nothing over them.
      const themes = ['space', 'sea', 'forest', 'dinos', 'ninja', 'sakura', 'mecha', 'portal', 'eclipse', 'storm']
      for (const [width, height, notch] of [[375, 812, 44], [412, 915, 0], [320, 568, 0]]) {
        await page.setViewportSize({ width, height })
        for (const theme of themes) {
          await page.evaluate((v) => localStorage.setItem('xkytick.theme', v), theme)
          await page.reload()
          await page.getByText('Feitas hoje: 2').waitFor()
          const seen = await page.evaluate((top) => {
            document.documentElement.style.setProperty('--safe-top', `${top}px`)
            const stage = document.querySelector('.stage').getBoundingClientRect()
            const covers = [...document.querySelectorAll('main .card, main button')].map((e) => e.getBoundingClientRect())
            const who = [...document.querySelectorAll('.stage [data-who]')].map((e) => e.getBoundingClientRect())
            return {
              who: who.length,
              hidden: who.filter((w) => covers.some((c) => c.top < w.bottom && c.bottom > w.top && c.left < w.right && c.right > w.left)).length,
              // Small fish and the like may float in the sky above the stage.
              cut: who.filter((w) => w.bottom > stage.top + top && (w.bottom > stage.bottom + 1 || w.top < stage.top + top - 1)).length,
              wide: document.documentElement.scrollWidth - innerWidth,
              doors: Math.round(document.querySelector('.doors').getBoundingClientRect().bottom),
            }
          }, notch)
          assert.ok(seen.who > 0 && seen.hidden === 0 && seen.cut === 0 && seen.wide <= 0, `${theme} at ${width} px: ${JSON.stringify(seen)}`)
          if (width === 375) assert.ok(seen.doors <= 812 - 34, `${theme}: the overview needs scrolling on an iPhone X (${seen.doors} px)`)
        }
      }
      await page.setViewportSize({ width: 375, height: 812 })
      // A theme that no longer exists (Magic was removed) falls back to the first one.
      await page.evaluate(() => localStorage.setItem('xkytick.theme', 'magic'))
      await page.reload()
      await page.locator('.world[data-theme=space] .stage [data-who]').first().waitFor()

      if (process.env.LAB_SHOTS) {
        for (const theme of ['space', 'forest', 'dinos', 'plain', 'ninja', 'sakura', 'mecha', 'portal', 'eclipse', 'storm']) {
          await page.evaluate((v) => localStorage.setItem('xkytick.theme', v), theme)
          await page.reload()
          await page.getByText('Feitas hoje: 2').waitFor()
          await shot(theme)
          await page.evaluate(() => (document.querySelector('main').style.visibility = 'hidden'))
          await shot(`scene-${theme}`)
        }
        await page.emulateMedia({ colorScheme: 'dark' })
        await page.evaluate(() => localStorage.setItem('xkytick.theme', 'sakura'))
        await page.reload()
        await page.getByText('Feitas hoje: 2').waitFor()
        await shot('dark')
      }
      // On a phone: no zoom by pinch, and only the notice when on its side.
      const phone = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await signedInAs(phone, lab, child)
      const touch = await phone.newPage()
      await touch.goto(lab.url)
      await touch.getByRole('heading', { name: 'Olá, Oruna!' }).waitFor()
      const cdp = await phone.newCDPSession(touch)
      const fingers = (k) => [{ x: 180 - k, y: 400, id: 0 }, { x: 190 + k, y: 400, id: 1 }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(20) })
      for (let k = 30; k <= 150; k += 10) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(k) })
        await touch.waitForTimeout(16)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await touch.waitForTimeout(300)
      assert.equal(await touch.evaluate(() => visualViewport.scale), 1, 'the page can be zoomed')
      const notice = touch.getByText('Vira o telemóvel ao alto')
      assert.equal(await notice.isVisible(), false)
      await touch.setViewportSize({ width: 812, height: 375 })
      await notice.waitFor()
      if (process.env.LAB_SHOTS) await touch.screenshot({ path: `${process.env.LAB_SHOTS}/c-side.png` })
      await touch.setViewportSize({ width: 412, height: 400 })
      assert.equal(await notice.isVisible(), false, 'an open keyboard is taken for a phone on its side')
      await phone.close()

      await button('Avisos').click()
      await page.getByText(/XkyTick \d+\.\d+\.\d+ \(.+\)/).waitFor()
      assert.deepEqual(wrong, [])
    } finally {
      await browser.close()
    }
  })

const exchangePart = (build) =>
  part(build, 1, async (lab) => {
    step('the parent sets the exchange, the child exchanges points for time, the parent undoes it')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const { child, childId } = await pairChild(parent, lab.url, 'oruna', 9)
      const open = async (who, height) => {
        const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height } })
        await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        await page.goto(lab.url)
        return page
      }
      const [phone, desk] = await Promise.all([open(child, 812), open(parent, 740)])
      const shot = (page, n) => (process.env.LAB_SHOTS ? page.screenshot({ path: `${process.env.LAB_SHOTS}/x-${n}.png`, fullPage: page === desk }) : null)
      const names = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']
      const today = (new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Lisbon' })).getDay() + 6) % 7
      const other = (today + 3) % 7

      await desk.getByText('Hora de dormir').waitFor() // ready-made library on Today
      await shot(desk, 'today')

      // Not an exchange day: the child sees which days are.
      await parent.cmd({ type: 'setExchange', enabled: true, minutesPerPoint: 5, days: [other + 1] })
      await phone.getByText(`Dias: ${names[other]}`).waitFor()
      await phone.getByRole('button', { name: /Trocar pontos por tempo/ }).click()
      await phone.getByText(`Podes trocar nestes dias: ${names[other]}.`).waitFor()
      assert.equal(await phone.getByRole('button', { name: /Trocar$/ }).count(), 0)
      await shot(phone, 'closed')

      // The parent opens today and changes the rate, on the settings screen.
      await desk.evaluate(() => (location.hash = '#/settings/exchange'))
      const box = desk.locator('section', { has: desk.getByRole('heading', { name: 'Trocar pontos por tempo' }) })
      await box.getByLabel(names[today]).check()
      await box.getByLabel('Minutos por cada ponto').fill('10')
      await box.getByRole('button', { name: 'Guardar' }).click()
      await desk.getByText('Guardado.').waitFor()
      await box.scrollIntoViewIfNeeded()
      if (process.env.LAB_SHOTS) await box.screenshot({ path: `${process.env.LAB_SHOTS}/x-settings.png` })

      await phone.getByText('Cada ponto vale 10 min.').waitFor()
      const more = phone.getByRole('button', { name: 'Mais um' })
      await more.click()
      await more.click()
      await phone.getByText('= 30 min').waitFor()
      await phone.getByText('Ficas com 6 pontos.').waitFor()
      await shot(phone, 'choose')
      await phone.getByRole('button', { name: /Trocar$/ }).click()
      await phone.getByText('Trocar 3 pontos por 30 min?').waitFor()
      assert.equal(await balance(parent, childId), 9, 'choosing already spent points')
      await shot(phone, 'confirm')

      // The answer is lost on the way: the child tries again and it counts once.
      let lost = 0
      await phone.route('**/api/commands', async (route) => {
        if (++lost > 3) return route.continue() // the app itself tries three times
        await route.fetch()
        await route.abort()
      })
      await phone.getByRole('button', { name: 'Sim, trocar' }).click()
      await phone.getByText('Não conseguimos confirmar a troca.', { exact: false }).waitFor()
      await phone.getByRole('button', { name: 'Sim, trocar' }).click()
      await phone.getByText('Ganhaste 30 min!').waitFor()
      assert.equal(await balance(parent, childId), 6)
      await phone.getByText('Trocado hoje: 30 min').waitFor()
      assert.equal(await phone.getByRole('button', { name: 'Mais um' }).count(), 0, 'the form is still under the good news')
      await shot(phone, 'done')
      await phone.evaluate(() => (location.hash = '#/'))
      await phone.getByText('Podes ganhar até 1 h').waitFor()
      const bottom = await phone.locator('.doors').evaluate((e) => e.getBoundingClientRect().bottom)
      assert.ok(bottom <= 812, `the overview needs scrolling on an iPhone X (${Math.round(bottom)} px)`)
      await shot(phone, 'home')

      await desk.getByText('Oruna trocou 3 pontos por 30 min.').waitFor()
      await desk.locator('.banner', { hasText: 'Oruna trocou' }).getByRole('button', { name: 'Abrir' }).click()
      await desk.getByRole('button', { name: 'Troca por 30 min' }).click()
      await shot(desk, 'undo')
      await desk.getByRole('button', { name: 'Desfazer a troca' }).click()
      await desk.getByText('Troca desfeita. Os pontos voltaram.').waitFor()
      assert.equal(await balance(parent, childId), 9)
      await until('the undone exchange closed to changes', async () => (await desk.getByRole('button', { name: 'Troca por 30 min' }).count()) === 0)

      await parent.cmd({ type: 'setExchange', enabled: false, minutesPerPoint: 10, days: [6, 7] })
      await until('the exchange gone from the child', async () => (await phone.getByText('Trocar pontos por tempo').count()) === 0)

      const verify = await parent.read('/api/verify')
      assert.ok(verify.every((x) => x.ok))
    } finally {
      await browser.close()
    }
  })

const firstPart = (build) =>
  part(build, 6, async (...labs) => {
    step('creating the first profile always says so (the live update may arrive before the answer)')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      await Promise.all(
        labs.map(async (lab, i) => {
          const parent = client(lab.url)
          await googleSignIn(lab, parent)
          await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
          const ctx = await browser.newContext({ locale: 'pt-PT' })
          await signedInAs(ctx, lab, parent)
          const page = await ctx.newPage()
          page.setDefaultTimeout(PATIENCE)
          // Half of them get the answer late, after the live update has redrawn the screen; the others as it comes.
          if (i % 2) await page.route('**/api/commands', async (route) => {
            const response = await route.fetch()
            await new Promise((r) => setTimeout(r, 50 * i))
            await route.fulfill({ response })
          })
          // The other half get their state late, after the answer: the order that used to lose the message.
          if (i % 2 === 0) await page.route('**/api/state', async (route) => {
            await new Promise((r) => setTimeout(r, 60 * i))
            await route.continue()
          })
          await page.goto(`${lab.url}/#/settings/children`)
          await page.getByRole('button', { name: /Adicionar/ }).click()
          await page.getByRole('radio', { name: /Zaruk/ }).click()
          await page.getByText('Zaruk nasceu numa ilha', { exact: false }).waitFor()
          if (!i && process.env.LAB_SHOTS) {
            await page.setViewportSize({ width: 375, height: 812 })
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the guardians are wider than the phone')
            await page.screenshot({ path: `${process.env.LAB_SHOTS}/guardians.png`, fullPage: true })
          }
          await page.getByRole('button', { name: 'Criar', exact: true }).click()
          await page.getByText('Perfil criado.').waitFor()
          await page.waitForTimeout(600)
          assert.equal(await page.getByText('Perfil criado.').count(), 1, 'the confirmation vanished')
          if (i) return
          await page.evaluate(() => (location.hash = '#/'))
          await page.getByRole('button', { name: /Nova tarefa/ }).click()
          await page.getByLabel('Tarefa', { exact: true }).selectOption({ label: '🪥 Lavar os dentes' })
          assert.equal(await page.locator('textarea, input:not([type]), input[type=text]').count(), 0, 'a new task has a field for free text')
          if (process.env.LAB_SHOTS) await page.screenshot({ path: `${process.env.LAB_SHOTS}/new-task.png`, fullPage: true })
          // The version on screen is the one in package.json, with its news in the parent's language.
          const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
          await page.setViewportSize({ width: 390, height: 844 })
          await page.evaluate(() => (location.hash = '#/settings/about'))
          await page.getByText(`Versão ${version}`).waitFor()
          await page.evaluate(() => (location.hash = '#/settings/news'))
          await page.getByRole('heading', { name: new RegExp(`^${version.replaceAll('.', '\\.')} · \\d+`) }).waitFor()
          await page.getByText('Esta lista de novidades, nas Definições.').waitFor()
          if (process.env.LAB_SHOTS) await page.locator('section', { hasText: 'Novidades' }).last().screenshot({ path: `${process.env.LAB_SHOTS}/news.png` })
        }),
      )
    } finally {
      await browser.close()
    }
  })

const organizePart = (build) =>
  part(build, 1, async (lab) => {
    step('the parent orders saved tasks and keeps them in groups, by finger and by buttons')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child } = await pairChild(parent, lab.url, 'rebito', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const state = () => parent.read('/api/state')
      for (const x of (await state()).templates) await parent.cmd({ type: 'archiveTemplate', id: x.id })
      for (const x of (await state()).routines) await parent.cmd({ type: 'archiveRoutine', id: x.id })
      const names = ['Arrumar os brinquedos', 'Dar comida ao animal', 'Fazer a cama', 'Trabalhos de casa', 'Lavar os dentes', 'Ler um livro', 'Pôr a mesa', 'Preparar a mochila', 'Tomar banho', 'Vestir']
      for (const name of names) await parent.cmd({ type: 'saveTemplate', name, durationMs: 300_000, value: 1 })
      await parent.cmd({ type: 'saveRoutine', name: 'Antes da escola', steps: [{ name: 'Vestir', durationMs: 300_000, value: 1 }] })

      const phone = { locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      const ctx = await browser.newContext(phone)
      await signedInAs(ctx, lab, parent)
      const page = await ctx.newPage()
      page.setDefaultTimeout(PATIENCE)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(lab.url)
      const button = (name) => page.getByRole('button', { name })
      const shot = (n, p = page) => (process.env.LAB_SHOTS ? p.screenshot({ path: `${process.env.LAB_SHOTS}/organize-${n}.png` }) : null)
      const fits = async (what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is wider than the phone`)
      const order = () => page.locator('[data-row]').evaluateAll((all) => all.map((e) => e.querySelector('.line select')?.selectedOptions[0].text ?? e.querySelector('.name').textContent.replace(/^\S+ /, '')))
      const startList = () => page.locator('.starts .start').evaluateAll((all) => all.map((e) => e.querySelector('span').textContent.replace(/^[▶▸▾] /, '')))
      await button(/▶ 👕 Vestir/).waitFor()
      const before = await startList()
      assert.equal(before[0], 'Antes da escola')

      await button(/Organizar/).tap()
      await page.getByRole('heading', { name: 'Organizar tarefas' }).waitFor()
      await fits('the organize screen')

      // A finger drags the last row, held near the top edge until the page scrolls to the first.
      const cdp = await ctx.newCDPSession(page)
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] })
      const handle = async (i) => {
        const h = page.locator('[data-row]').nth(i).locator('.handle')
        await h.scrollIntoViewIfNeeded()
        const b = await h.boundingBox()
        return [b.x + b.width / 2, b.y + b.height / 2]
      }
      const last = (await order()).length - 1
      let [x, y] = await handle(last)
      await touch('touchStart', x, y)
      for (let k = 1; k <= 8; k++) await touch('touchMove', x, y + ((130 - y) * k) / 8)
      await until('the page scrolled along', async () => (await page.locator('[data-row]').first().boundingBox()).y > 130)
      await shot('drag')
      const top = await page.locator('[data-row]').first().boundingBox()
      await touch('touchMove', x, top.y + 2)
      await touch('touchEnd')
      assert.equal((await order())[0], 'Vestir')

      // A drag the system interrupts changes nothing.
      const kept = await order()
      ;[x, y] = await handle(0)
      await touch('touchStart', x, y)
      await touch('touchMove', x, y + 150)
      await touch('touchCancel')
      assert.deepEqual(await order(), kept)

      step('groups: created, filled, moved whole; nothing is kept without a name')
      await button(/Novo grupo/).tap()
      assert.ok(await button('Guardar', { exact: true }).isDisabled(), 'a group without a name could be saved')
      await page.locator('select:focus').selectOption({ label: 'Escola' })
      await button(/Novo grupo/).tap()
      await page.locator('select:focus').selectOption({ label: 'Casa' })
      const into = async (name, group) => {
        await page.locator('.name', { hasText: name }).tap()
        await page.getByLabel('Grupo', { exact: true }).selectOption({ label: group })
        await page.locator('.name', { hasText: name }).tap()
      }
      for (const n of ['Preparar a mochila', 'Trabalhos de casa', 'Antes da escola']) await into(n, 'Escola')
      for (const n of ['Pôr a mesa', 'Fazer a cama', 'Arrumar os brinquedos']) await into(n, 'Casa')
      await button('Opções de Casa').tap()
      await button('Subir').tap()
      await page.locator('.name', { hasText: 'Fazer a cama' }).tap()
      await button('Subir').tap()
      await shot('groups')
      await fits('the groups')
      const want = ['Vestir', 'Dar comida ao animal', 'Lavar os dentes', 'Ler um livro', 'Tomar banho', 'Casa', 'Fazer a cama', 'Pôr a mesa', 'Arrumar os brinquedos', 'Escola', 'Preparar a mochila', 'Trabalhos de casa', 'Antes da escola']
      assert.deepEqual(await order(), want)
      assert.equal((await state()).settings.shelf.rev, 0, 'something was kept before Save')
      await button('Guardar', { exact: true }).tap()

      step('the start list shows it, opens groups, remembers them, and still starts with one tap')
      await button(/Organizar/).waitFor()
      assert.deepEqual(await startList(), ['👕 Vestir', '🥫 Dar comida ao animal', '🪥 Lavar os dentes', '📖 Ler um livro', '🚿 Tomar banho'])
      await shot('closed')
      await button(/Escola/).tap()
      await button(/▶ 📚/).waitFor()
      await page.reload()
      await button(/▶ 📚/).waitFor()
      assert.equal(await button(/▶ 🛌/).count(), 0, 'a closed group opened by itself')
      await shot('open')
      await fits('the grouped start list')
      const other = await browser.newContext({ locale: 'pt-PT', viewport: { width: 1280, height: 800 } })
      await signedInAs(other, lab, parent)
      const desk = await other.newPage()
      await desk.goto(lab.url)
      await desk.getByRole('button', { name: /Casa/ }).click()
      await desk.getByRole('button', { name: /▶ 🛌/ }).waitFor()

      step('a change made meanwhile on another device is not overwritten')
      await button(/Organizar/).tap()
      await desk.getByRole('button', { name: /Organizar/ }).click()
      const from = await desk.locator('[data-row] .handle').nth(4).boundingBox()
      const to = await desk.locator('[data-row]').first().boundingBox()
      await desk.mouse.move(from.x + 10, from.y + 10)
      await desk.mouse.down()
      await desk.mouse.move(from.x + 10, to.y + 2, { steps: 5 })
      await shot('desk', desk)
      await desk.mouse.up()
      await desk.getByRole('button', { name: 'Guardar', exact: true }).click()
      await desk.getByRole('button', { name: /Organizar/ }).waitFor()
      await button('Opções de Casa').tap()
      await button('Desfazer grupo').tap()
      await button('Guardar', { exact: true }).tap()
      await page.getByText('A ordem foi alterada noutro aparelho', { exact: false }).waitFor()
      assert.equal((await order())[0], 'Tomar banho')
      await button('Opções de Casa').tap()
      await button('Desfazer grupo').tap()
      await button('Guardar', { exact: true }).tap()
      await button(/Organizar/).waitFor()
      const s = await state()
      assert.deepEqual([s.templates.length, s.settings.shelf.groups.map((g) => g.name)], [10, ['Escola']], 'undoing a group lost something')

      await button(/▶ 📚/).tap()
      await until('the task from a group running', async () => (await state()).children[0].active?.state === 'running')
      assert.ok(!JSON.stringify(await child.read('/api/state')).includes('Escola'), 'the child received the groups')

      step('a group left without tasks goes from Today and stays in Organize')
      const [school] = (await state()).settings.shelf.groups
      for (const [kind, id] of school.items.map((x) => x.split(':'))) await parent.cmd(kind === 'task' ? { type: 'archiveTemplate', id } : { type: 'archiveRoutine', id })
      await until('the empty group gone', async () => (await page.locator('.group').count()) === 0)
      assert.ok((await startList()).length > 0)
      await button(/Organizar/).tap()
      await button('Opções de Escola').waitFor()
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })

const libraryPart = (build) =>
  part(build, 1, async (lab) => {
    step('the library: tasks and routines move between in use and not in use')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      await pairChild(parent, lab.url, 'rebito', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const state = () => parent.read('/api/state')
      const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await signedInAs(ctx, lab, parent)
      const page = await ctx.newPage()
      page.setDefaultTimeout(PATIENCE)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${lab.url}/#/library`)
      const shot = async (n, p = page) => (process.env.LAB_SHOTS ? p.screenshot({ path: `${process.env.LAB_SHOTS}/library-${n}.png`, fullPage: n !== 'told' }) : null)
      const fits = async (what) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what} is wider than the phone`)
      const tasks = page.getByRole('region', { name: 'Tarefas' })
      const routines = page.getByRole('region', { name: 'Rotinas' })
      const button = (where, name) => where.getByRole('button', { name, exact: true })

      // A task with the family's own minutes goes out and comes back with them.
      await button(tasks, 'Editar: Lavar os dentes').tap()
      await page.getByLabel('Minutos').fill('4')
      await button(tasks, 'Guardar').tap()
      await until('the new minutes', async () => (await state()).templates.some((x) => x.name === 'Lavar os dentes' && x.durationMs === 240_000))
      await button(tasks, 'Tirar: Lavar os dentes').tap()
      await page.getByText('Lavar os dentes: fora de uso.').waitFor()
      await shot('told')
      await fits('the tasks in use')
      await shot('tasks')
      await tasks.getByRole('button', { name: 'Por usar' }).tap()
      await tasks.getByText('Higiene e corpo').tap()
      await tasks.getByText('Na rotina: Hora de dormir, Manhã').waitFor()
      await fits('the tasks not in use')
      await shot('tasks-unused')
      await button(tasks, 'Usar: Lavar os dentes').tap()
      await until('the task back', async () => (await state()).templates.some((x) => x.name === 'Lavar os dentes' && x.durationMs === 240_000))

      // The search finds a task in use or not, by a similar word too, and nothing typed leaves the phone.
      const sent = []
      page.on('request', (r) => sent.push(r.url() + (r.postData() ?? '')))
      const box = tasks.getByRole('searchbox')
      await box.fill('televisao')
      await button(tasks, 'Usar: Desligar os ecrãs').waitFor()
      assert.equal(await tasks.getByRole('button', { name: /^Usar:/ }).count(), 1)
      await button(tasks, 'Usar: Desligar os ecrãs').tap()
      await button(tasks, 'Tirar: Desligar os ecrãs').waitFor()
      await box.fill('lavar')
      await button(tasks, 'Tirar: Lavar os dentes').waitFor()
      await button(tasks, 'Usar: Lavar as mãos').waitFor()
      await fits('the results')
      await shot('search')
      await button(tasks, 'Editar: Lavar os dentes').tap()
      await page.getByLabel('Minutos').waitFor()
      await button(tasks, 'Cancelar').tap()
      await box.fill('xyzzy')
      await tasks.getByText('Nenhuma tarefa encontrada', { exact: false }).waitFor()
      await box.fill('')
      await tasks.getByText('Lavar a cara').waitFor() // the open category is still open
      assert.ok(!sent.some((r) => /televisao|xyzzy/.test(r)), 'what was typed in the search was sent')

      // An app routine: seen whole, used, changed, back to the original.
      await routines.getByRole('button', { name: 'Por usar (9)' }).tap()
      await routines.getByText('Pôr a mesa').waitFor()
      await fits('the routines not in use')
      await shot('routines-unused')
      await button(routines, 'Usar: Refeições').tap()
      await routines.getByRole('button', { name: 'Em uso (4)' }).tap()
      await button(routines, 'Editar: Refeições').tap()
      await fits('the routine form')
      await shot('routine-form')
      await button(routines, 'Remover passo').first().tap()
      await button(routines, 'Guardar').tap()
      await routines.getByText('Da app · alterada').waitFor()
      await shot('routines')
      await button(routines, 'Repor original: Refeições').tap()
      await until('the original back', async () => (await state()).routines.find((r) => r.starter === 'meals').steps.length === 4)

      // One made by the parent: told apart, set aside, and deleted only after asking.
      await button(routines, '＋ Criar rotina').tap()
      await page.getByLabel('Nome da rotina').selectOption({ label: 'Música' })
      await button(routines, '＋ Passo').tap()
      await routines.getByRole('button', { name: 'Procurar tarefas' }).tap()
      await routines.getByRole('searchbox').fill('danc')
      await fits('the search in the form')
      await shot('form-search')
      await button(routines, '💃 Dançar').tap()
      assert.equal(await page.getByLabel('Tarefa', { exact: true }).inputValue(), 'dance')
      await button(routines, 'Guardar').tap()
      await routines.getByText('Criada por ti').waitFor()
      await button(routines, 'Tirar: Música').tap()
      await routines.getByRole('button', { name: 'Por usar (9)' }).tap()
      assert.equal(await routines.getByRole('button', { name: /^Apagar/ }).count(), 1, 'an app routine can be deleted')
      await button(routines, 'Apagar: Música').tap()
      await button(routines, 'Não').tap()
      assert.equal((await state()).unused.routines.length, 1)
      await button(routines, 'Apagar: Música').tap()
      await button(routines, 'Sim').tap()
      await until('the routine gone', async () => (await state()).unused.routines.length === 0)

      // On a computer both boards are in sight.
      const wide = await browser.newContext({ locale: 'pt-PT', viewport: { width: 1280, height: 800 } })
      await signedInAs(wide, lab, parent)
      const desk = await wide.newPage()
      await desk.goto(`${lab.url}/#/library`)
      await desk.getByRole('heading', { name: 'Por usar (8)' }).waitFor()
      assert.ok(await desk.getByRole('heading', { name: 'Em uso (4)' }).isVisible())
      await desk.locator('summary', { hasText: 'Refeições' }).click()
      await shot('desk', desk)
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })

const settingsPart = (build) =>
  part(build, 1, async (lab) => {
    step('settings: a short list that says how each thing is, one screen for each')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { childId } = await pairChild(parent, lab.url, 'rebito', 5)
      await parent.cmd({ type: 'setLang', lang: 'pt-PT' })
      const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await signedInAs(ctx, lab, parent)
      const page = await ctx.newPage()
      page.setDefaultTimeout(PATIENCE)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      const shot = (n, p = page) => (process.env.LAB_SHOTS ? p.screenshot({ path: `${process.env.LAB_SHOTS}/set-${n}.png`, fullPage: true }) : null)
      const line = (name) => page.getByRole('link', { name })
      const back = page.getByRole('link', { name: '‹ Definições' })
      await page.goto(`${lab.url}/#/settings`)
      await line(/Aparelhos/).waitFor()
      await shot('list')
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      assert.ok(height <= 812 * 1.95, `the list is ${height} px tall`)
      assert.equal(await page.getByRole('radio').count() + (await page.getByRole('checkbox').count()), 0, 'forms are still in the list')
      for (const [name, value] of [[/Crianças/, 'Rebito'], [/Aparelhos/, '2 aparelhos'], [/Pontos ao longo/, 'Acumular sempre'], [/Trocar pontos/, '1 ponto = 5'], [/Lembretes/, '2\u00a0min · 30\u00a0s'], [/Avisos e som/, 'Avisos'], [/Sobre/, 'Versão 0.']])
        assert.ok((await line(name).textContent()).includes(value), `${name} does not say ${value}`)

      step('a change shows in the list; the phone’s Back leaves one screen at a time')
      await line(/Pontos ao longo/).tap()
      await page.getByLabel('Reiniciar todas as semanas').tap()
      await parent.cmd({ type: 'adjust', childId, delta: 1, note: '' }) // the family changes while the form is open
      await page.waitForTimeout(700)
      assert.ok(await page.getByLabel('Reiniciar todas as semanas').isChecked(), 'an update of the family undid the choice')
      await page.getByRole('button', { name: 'Guardar', exact: true }).tap()
      await page.getByText('Guardado.').waitFor()
      await shot('points')
      await page.goBack()
      await page.getByText('Reiniciar todas as semanas').waitFor()
      assert.equal(await page.getByText('Guardado.').count(), 0, 'the confirmation followed to the list')
      await line(/Lembretes/).tap()
      await back.tap()
      await page.waitForFunction(() => document.activeElement?.id === 'set-reminders')

      step('pairing: the code leaves once used, and the confirmation is in sight on every screen')
      await line(/Crianças/).tap()
      await page.getByRole('button', { name: 'Emparelhar aparelho' }).tap()
      const code = (await page.locator('.code').textContent()).replace(/\s/g, '')
      await shot('pair')
      const tablet = client(lab.url)
      assert.equal((await tablet.call('POST', '/api/pair', { code, lang: 'pt-PT' })).status, 200)
      await page.getByText('O aparelho «Browser»', { exact: false }).waitFor()
      await page.locator('.code').waitFor({ state: 'detached' })
      await back.tap()
      await line(/À espera da tua confirmação/).waitFor()
      assert.equal(await page.getByText('Browser').count(), 1, 'the confirmation is asked twice')
      await shot('pending')
      await page.locator('.settings').getByRole('button', { name: 'Confirmar', exact: true }).tap()
      await line(/3 aparelhos/).waitFor()

      step('light or dark is chosen on this device; one notice after an update; the footer')
      const ground = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
      const DARK = 'rgb(15, 18, 41)'
      const LIGHT = 'rgb(245, 245, 252)'
      assert.equal(await ground(), LIGHT)
      await page.getByLabel('Aparência', { exact: true }).selectOption('dark')
      assert.equal(await ground(), DARK)
      await page.reload()
      await line(/Aparelhos/).waitFor()
      assert.equal(await ground(), DARK, 'the choice was lost')
      await shot('dark')
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.getByLabel('Aparência', { exact: true }).selectOption('light')
      assert.equal(await ground(), LIGHT, 'the device won over the choice')
      await page.getByLabel('Aparência', { exact: true }).selectOption('auto')
      assert.equal(await ground(), DARK)
      await page.emulateMedia({ colorScheme: 'light' })
      const notice = page.getByText('O XkyTick tem novidades.')
      assert.equal(await notice.count(), 0, 'a new device was told what is new')
      const old = () => page.evaluate(() => localStorage.setItem('xkytick.newsSeen', '0.14.0'))
      await old()
      await page.reload()
      await notice.waitFor()
      await shot('notice')
      await page.getByRole('button', { name: 'Ver novidades' }).tap()
      await page.getByRole('heading', { name: 'Novidades' }).waitFor()
      await notice.waitFor({ state: 'detached' })
      const listed = async () => (await page.locator('main h3').allTextContents()).map((h) => h.split(' ')[0])
      const missed = await listed()
      assert.deepEqual(missed.slice(-2), ['0.16.0', '0.15.0'], 'the notice does not open what was missed')
      assert.ok(!missed.includes('0.14.0'), 'news already seen came again')
      assert.equal(await page.evaluate(() => localStorage.getItem('xkytick.newsSeen')), missed[0], 'the current version is not kept as seen')
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'the news are too wide')
      await shot('news-missed')
      await page.reload()
      await page.getByRole('heading', { name: 'Novidades' }).waitFor()
      assert.equal(await notice.count(), 0, 'the notice came twice')
      assert.deepEqual(await listed(), missed)
      await page.getByRole('link', { name: 'Ver todas' }).tap()
      await until('the whole list', async () => (await listed()).at(-1) === '0.1.0')
      assert.equal(await page.getByRole('link', { name: 'Ver todas' }).count(), 0)
      await back.tap()
      await line(/Novidades/).tap()
      await until('the whole list from the settings', async () => (await listed()).at(-1) === '0.1.0')
      await back.tap()
      await old()
      await page.reload()
      await notice.waitFor()
      await page.getByRole('button', { name: 'Fechar', exact: true }).tap()
      await page.reload()
      await line(/Aparelhos/).waitFor()
      assert.equal(await notice.count(), 0, 'a closed notice came back')
      assert.match(await page.locator('footer').textContent(), /XkyTick v[\d.]+ by xkyriver on xion/)
      assert.equal(await page.locator('footer a').count(), 0, 'the footer is only the signature')
      assert.ok(await page.getByRole('button', { name: 'Terminar sessão' }).evaluate((b) => {
        const all = [...document.querySelectorAll('main a, main button, main select')]
        return all.at(-1) === b && !b.closest('.group')
      }), '«Terminar sessão» is not the last thing, outside the groups')

      step('about: the app, its version, who makes it and the links')
      const pictures = []
      page.on('request', (r) => r.url().endsWith('/about/xkyriver.webp') && pictures.push(r.url()))
      await line(/Sobre/).tap()
      await page.getByRole('heading', { name: 'Feito por xkyriver em xion' }).waitFor()
      assert.match(await page.getByText(/^Versão 0\./).locator('..').textContent(), /· \d\d\/\d\d\/\d{4}/)
      const picture = page.getByRole('img', { name: 'xkyriver' })
      await picture.scrollIntoViewIfNeeded()
      await until('the picture', () => picture.evaluate((i) => i.complete && i.naturalWidth === 960))
      assert.equal(pictures.length, 1)
      const about = page.locator('section.about')
      assert.deepEqual(await about.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href'))), ['https://xkyriver.com/pt/', '/pt/privacy/', '/pt/terms/', 'https://github.com/xkyriver/xkytick', 'mailto:privacy@xkytick.xkyriver.com'])
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'about is too wide')
      assert.ok(await picture.evaluate((i) => i.getBoundingClientRect().width >= i.parentElement.clientWidth), 'the picture does not fill the card')
      await shot('about')
      await page.emulateMedia({ colorScheme: 'dark' })
      await shot('about-dark')
      await page.emulateMedia({ colorScheme: 'light' })
      await back.tap()
      await page.route('**/version.json', (r) => r.fulfill({ json: { version: '99.0.0', build: 'x', entry: '/assets/app-other.js' } }))
      await page.reload()
      await page.getByRole('link', { name: /Sobre.*Atualização disponível/ }).tap()
      await about.getByRole('button', { name: 'Atualizar' }).waitFor()
      await shot('about-update')
      await page.unroute('**/version.json')
      await back.tap()
      await page.reload()
      await line(/Aparelhos/).waitFor()

      step('language and time zone change in the list')
      await page.getByLabel('Fuso horário', { exact: true }).selectOption('Atlantic/Azores')
      await until('the zone kept', async () => (await parent.read('/api/state')).settings.zone === 'Atlantic/Azores')
      await page.getByLabel('Língua', { exact: true }).selectOption('en-US')
      await page.getByRole('link', { name: /About.*Version 0\./ }).tap()
      await page.getByRole('heading', { name: 'Made by xkyriver on xion' }).waitFor()
      assert.equal(await about.locator('a').first().getAttribute('href'), 'https://xkyriver.com/')
      await shot('about-en')
      await page.getByRole('link', { name: '‹ Settings' }).tap()
      await page.getByRole('link', { name: /Devices/ }).waitFor()
      await page.getByLabel('Language', { exact: true }).selectOption('pt-PT')
      await line(/Aparelhos/).tap()
      await page.getByText('Browser').first().waitFor()
      await shot('devices')

      step('erasing one child: asked twice, her phone stops, the other child stays')
      const other = await pairChild(parent, lab.url, 'oruna', 7)
      await page.goto(`${lab.url}/#/settings/children`)
      const row = page.locator('.item').filter({ hasText: 'Rebito' })
      await row.getByRole('button', { name: 'Apagar…' }).tap()
      const gone = page.getByRole('button', { name: 'Apagar esta criança' })
      assert.ok(await gone.isDisabled(), 'one tap is enough to erase a child')
      await page.getByLabel('Para confirmar').fill('apagar')
      await shot('erase-child')
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'the form is too wide')
      assert.equal((await tablet.call('GET', '/api/state')).status, 200)
      await gone.tap()
      await page.getByText('Foi apagado tudo sobre esta criança.').waitFor()
      await row.waitFor({ state: 'detached' })
      assert.equal((await tablet.call('GET', '/api/state')).status, 401, 'an erased child still gets in')
      const [left, copy] = [await parent.read('/api/state'), JSON.stringify(await parent.read('/api/export'))]
      assert.deepEqual(left.children.map((c) => [c.id, c.balance]), [[other.childId, 7]])
      assert.ok(left.templates.length > 0 && !copy.includes(childId), 'something of the child stayed, or the library went')

      step('a change to the privacy policy is told in the app, until it is read')
      let told = null
      await page.route('**/api/state', async (route) => {
        const answer = await route.fetch()
        await route.fulfill({ response: answer, json: { ...(await answer.json()), terms: { version: '2027-02-01', text: 'Texto de exemplo da alteração.' } } })
      })
      await page.route('**/api/commands', (route) => {
        told = route.request().postDataJSON().cmd
        return route.fulfill({ json: { ok: null, version: 1 } })
      })
      await page.goto(`${lab.url}/#/`)
      await page.reload()
      await page.getByText('Texto de exemplo da alteração.').waitFor()
      assert.equal(await page.getByRole('link', { name: 'Política de privacidade' }).getAttribute('href'), '/pt/privacy/')
      await shot('terms')
      await page.getByRole('button', { name: 'Já li' }).tap()
      await until('the reading told', () => told !== null)
      assert.deepEqual(told, { type: 'seenTerms', version: '2027-02-01' })

      step('reporting a problem: an email the parent sends; nothing typed reaches our server')
      const helped = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await signedInAs(helped, lab, parent)
      await helped.route('https://accounts.google.com/**', (route) => route.fulfill({ body: 'simulated account chooser' }))
      const form = await helped.newPage()
      form.setDefaultTimeout(PATIENCE)
      const asked = []
      form.on('request', (r) => asked.push(`${r.url()} ${r.postData() ?? ''}`))
      await form.goto(`${lab.url}/#/settings`)
      await form.getByRole('link', { name: /Reportar um problema Por email/ }).tap()
      const send = form.getByRole('button', { name: 'Abrir no Gmail' })
      assert.ok(await send.isDisabled(), 'an empty report can be sent')
      await form.getByLabel('O que aconteceu').fill('O relógio parou-zzz')
      await form.getByText('Ver exatamente o que vai').tap()
      await shot('report', form)
      assert.ok((await form.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'the report is too wide')
      const shown = await form.locator('pre').textContent()
      const [mail] = await Promise.all([helped.waitForEvent('page'), send.tap()])
      await mail.waitForURL('https://accounts.google.com/AccountChooser?**')
      const message = (tab) => new URL(new URL(tab.url()).searchParams.get('continue')).searchParams
      const sent = message(mail)
      assert.equal(sent.get('to'), 'support@xkytick.xkyriver.com')
      assert.equal(sent.get('body'), `O relógio parou-zzz\n\n---\n${shown}`, 'what goes is not what was shown')
      assert.ok(!shown.includes('Oruna') && !shown.includes(other.childId), 'the details say something of the family')
      assert.ok(!asked.some((r) => /zzz/.test(r)), 'the text went to our server')
      await form.getByLabel('Incluir detalhes técnicos').uncheck()
      const [bare] = await Promise.all([helped.waitForEvent('page'), send.tap()])
      await bare.waitForURL('https://accounts.google.com/AccountChooser?**')
      assert.equal(message(bare).get('body'), 'O relógio parou-zzz')

      // On a phone the app opens instead of a page: Gmail's own on an iPhone, the phone's mail on Android.
      for (const [userAgent, start] of [
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'googlegmail:///co?to=support%40xkytick.xkyriver.com&subject='],
        ['Mozilla/5.0 (Linux; Android 15; Fictional) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 'mailto:support@xkytick.xkyriver.com?subject='],
      ]) {
        const pocket = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, userAgent })
        await signedInAs(pocket, lab, parent)
        const phone = await pocket.newPage()
        phone.setDefaultTimeout(PATIENCE)
        const gone = []
        const wire = await pocket.newCDPSession(phone)
        await wire.send('Page.enable')
        wire.on('Page.frameRequestedNavigation', (e) => gone.push(e.url))
        await phone.goto(`${lab.url}/#/settings/report`)
        await phone.getByLabel('O que aconteceu').fill('Não toca & não vibra')
        await phone.getByRole('button', { name: 'Abrir no Gmail' }).tap()
        await until('the mail app', () => gone.some((u) => u.startsWith(start) && u.includes('N%C3%A3o%20toca%20%26%20n%C3%A3o%20vibra')))
        assert.equal(pocket.pages().length, 1, 'a page opened too')
        await pocket.close()
      }

      const wide = await browser.newContext({ locale: 'pt-PT', viewport: { width: 1280, height: 800 } })
      await signedInAs(wide, lab, parent)
      const desk = await wide.newPage()
      await desk.goto(`${lab.url}/#/settings`)
      await desk.getByRole('link', { name: /Aparelhos/ }).waitFor()
      await shot('desk', desk)

      await desk.getByRole('link', { name: /Sobre/ }).click()
      await desk.getByRole('img', { name: 'xkyriver' }).scrollIntoViewIfNeeded()
      await shot('about-desk', desk)
      await desk.goBack()

      step('signing out at the end of the list: only this device leaves, and says why when it cannot')
      await desk.route('**/auth/logout', (route) => route.abort())
      await desk.getByRole('button', { name: 'Terminar sessão' }).click()
      await desk.getByRole('alert').waitFor()
      const session = client(lab.url)
      await googleSignIn(lab, session)
      await session.cmd({ type: 'setLang', lang: 'pt-PT' })
      const own = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await signedInAs(own, lab, session)
      await parent.call('POST', '/api/registrations/settings', { open: true })
      const phone = await own.newPage()
      phone.setDefaultTimeout(PATIENCE)
      await phone.goto(`${lab.url}/#/settings`)
      await phone.getByRole('button', { name: 'Terminar sessão' }).tap()
      await phone.getByText(/Entrar com Google/).waitFor()
      await phone.getByText('É a primeira vez?', { exact: false }).waitFor()
      await shot('signed-out', phone)
      const answers = await Promise.all([session, parent, other.child].map(async (who) => (await who.call('GET', '/api/state')).status))
      assert.deepEqual(answers, [401, 200, 200], 'signing out did not end this session alone')
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  })

const landingPart = (build) =>
  part(build, 1, async (lab) => {
    step('the address is the landing page for a visitor and the app for a device with a session')
    const parent = client(lab.url)
    const isApp = (html) => html.includes('<div id="app">')
    const [visit, app] = await Promise.all(['/', '/app/'].map(async (p) => (await parent.call('GET', p)).text()))
    assert.ok(!isApp(visit) && isApp(app))
    assert.match(visit, /og:image" content="https:\/\/xkytick\.xkyriver\.com\/og\.png"/)
    for (const p of ['/assets/index-missing.js', '/nowhere']) {
      const r = await parent.call('GET', p)
      const text = await r.text()
      assert.ok(r.status === 404 && text.includes('Page not found'), `${p} answered ${r.status}`)
    }

    step('every answer has the security headers, from the Worker or straight from the files')
    const script = /\/assets\/app-[\w-]+\.js/.exec(app)[0]
    for (const p of ['/', '/pt/', '/app/', '/privacy/', '/pt/terms/', '/nowhere', '/sw.js', '/404.css', script, '/api/me', '/api/registrations', '/api/state', '/auth/login']) {
      const h = (await parent.call('GET', p)).headers
      for (const [name, value] of SECURITY_HEADERS) assert.equal(h.get(name), value, `${p}: ${name}`)
    }

    await googleSignIn(lab, parent)
    const { child } = await pairChild(parent, lab.url, 'oruna', 5)
    const home = await child.call('GET', '/')
    const opened = await home.text()
    assert.equal(home.headers.get('Vary'), 'Cookie')
    assert.match(home.headers.get('Cache-Control'), /private/)
    assert.ok(isApp(opened), 'an installed phone opened the landing page')

    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--use-fake-device-for-media-stream'] })
    try {
      const open = async (path, options = {}, prepare) => {
        const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 320, height: 640 }, ...options })
        await prepare?.(ctx)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        page.on('pageerror', (e) => wrong.push(e.message))
        page.on('response', (r) => r.status() >= 400 && wrong.push(`${r.status()} ${r.url()}`))
        await page.goto(lab.url + path)
        return page
      }
      const wrong = []

      step('landing: languages, older links and the installed icon lead to the right place')
      await Promise.all([
        open('/').then((p) => p.getByRole('heading', { name: /Less “hurry up”/ }).waitFor()),
        open('/', { locale: 'pt-PT' }).then((p) => p.waitForURL('**/pt/')),
        open('/#/start?code=ABCD2345', { locale: 'pt-PT' }).then((p) => p.waitForURL('**/app/#/start?code=ABCD2345')),
        open('/', {}, (ctx) => ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))).then((p) => p.waitForURL('**/app/')),
        open('/pt/').then(async (p) => {
          await p.getByRole('link', { name: 'EN', exact: true }).click()
          await p.getByRole('heading', { name: /Less “hurry up”/ }).waitFor()
          assert.equal(await p.evaluate(() => localStorage.getItem('xkytick.lang')), 'en-US')
        }),
      ])

      step('the public pages have the same footer, in their language')
      for (const [path, names] of [
        ['pt/', ['Abrir a app', 'Reportar um problema', 'Privacidade', 'Termos', 'Código-fonte', 'English', 'Mais apps da XKYRIVER']],
        ['', ['Open the app', 'Report a problem', 'Privacy', 'Terms', 'Source code', 'Português', 'More apps by XKYRIVER']],
      ])
        for (const name of ['', 'privacy/', 'terms/']) {
          const p = await open(`/${path}${name}`)
          assert.deepEqual(await p.locator('.foot-links a').allTextContents(), names, `/${path}${name}`)
          assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `/${path}${name} is too wide`)
          if (!name) await p.locator('footer').screenshot({ path: `${process.env.LAB_SHOTS || build.dir}/foot-${path ? 'pt' : 'en'}.png` })
          const other = await p.locator('.foot-links [data-set-lang]').getAttribute('href')
          assert.equal((await parent.call('GET', other)).status, 200)
          await p.context().close()
        }
      const [robots, map] = await Promise.all(['/robots.txt', '/sitemap.xml'].map(async (p) => (await parent.call('GET', p)).text()))
      assert.match(robots, /Disallow: \/app\//)
      for (const [, at] of map.matchAll(/<loc>https:\/\/xkytick\.xkyriver\.com(.*?)<\/loc>/g)) assert.equal((await fetch(lab.url + at)).status, 200, `the site map lists ${at}`)

      step('landing: the two screens to try, on a narrow phone')
      const page = await open('/pt/')
      const button = (name) => page.locator('#demo').getByRole('button', { name })
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'the page is too wide')
      await button('Já terminei!').click()
      await button('Ainda não, continua').click()
      await button('Já terminei!').click()
      await button('Aprovar +2').click()
      assert.deepEqual(await page.locator('[data-balance]').allTextContents(), ['16', '16'])
      await button('Outra vez').click()
      assert.deepEqual(await page.locator('[data-balance]').allTextContents(), ['14', '14'])

      step('the security policy lets the camera read a code, and stops a script that is not ours')
      const scan = await open('/app/', { locale: 'pt-PT', permissions: ['camera'] })
      await scan.getByRole('button', { name: 'Emparelhar este aparelho' }).click()
      await scan.getByRole('button', { name: /Ler código/ }).click()
      await scan.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
      await scan.getByRole('button', { name: 'Parar câmara' }).click()
      const lost = await open('/nowhere-at-all').catch(() => null)
      assert.equal(await lost.evaluate(() => getComputedStyle(document.body).display), 'grid', 'the error page lost its style')
      wrong.splice(0, wrong.length, ...wrong.filter((w) => !w.endsWith('/nowhere-at-all')))
      const strict = await (await browser.unwatchedContext()).newPage()
      await strict.goto(`${lab.url}/app/`)
      assert.equal(await strict.evaluate(() => {
        const s = document.createElement('script')
        s.textContent = 'window.foreign = true'
        document.body.append(s)
        return window.foreign === undefined
      }), true, 'an inline script ran')

      step('without a network the phone still opens the app, never the landing page')
      const phone = await open('/', { locale: 'pt-PT' }, (ctx) => signedInAs(ctx, lab, child))
      await phone.getByRole('heading', { name: 'Olá, Oruna!' }).waitFor()
      await phone.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
      await phone.reload()
      await phone.goto(`${lab.url}/pt/`)
      await phone.getByRole('heading', { name: /Menos/ }).waitFor()
      const kept = await phone.evaluate(async () => {
        const all = await Promise.all((await caches.keys()).map(async (k) => Promise.all((await (await caches.open(k)).keys()).map(async (r) => [new URL(r.url).pathname, await (await caches.match(r)).clone().text()]))))
        return Object.fromEntries(all.flat())
      })
      assert.ok(isApp(kept['/app/']) && !kept['/'] && !kept['/pt/'], 'the stored page is not the app')
      await phone.context().setOffline(true)
      await phone.goto(`${lab.url}/`)
      await phone.locator('#app main').waitFor()
      assert.deepEqual(wrong, [])
    } finally {
      await browser.close()
    }
  })

/** Other families: registering, never seeing each other, and erasing everything. */
const familiesPart = (build) =>
  part(build, 1, async (lab) => {
    const as = async (name) => {
      Object.assign(lab.google, name === 'owner' ? { sub: 'lab-google-parent', email: 'parent@example.com' } : { sub: `lab-${name}`, email: `${name}@example.com` })
      const who = client(lab.url)
      return { who, hash: await googleSignIn(lab, who) }
    }
    const status = async (who, method, path, body) => (await who.call(method, path, body)).status
    const accept = { adult: true, terms: TERMS_VERSION, lang: 'pt-PT' }
    const settings = '/api/registrations/settings'

    step('families: closed until the owner opens them; nothing exists before the terms are accepted')
    const { who: owner } = await as('owner')
    const own = await pairChild(owner, lab.url, 'mirelva', 7)
    assert.match((await as('ana')).hash, /error=signupsClosed/)
    assert.deepEqual(await owner.read('/api/registrations'), { open: false })
    assert.equal(await status(own.child, 'POST', settings, { open: true }), 404, 'a child opened registrations')
    assert.deepEqual(await (await owner.call('POST', settings, { open: true })).json(), { open: true, families: 0, max: 50 })
    const { who: ana, hash } = await as('ana')
    assert.equal(hash, '#/welcome')
    assert.deepEqual(await ana.read('/api/me').then((m) => [m.role, m.signup]), [null, true])
    assert.equal(await status(ana, 'POST', '/auth/signup', { ...accept, adult: false }), 400)
    assert.equal(await status(ana, 'POST', '/auth/signup', { ...accept, terms: 'old' }), 400)
    assert.equal(await status(client(lab.url), 'POST', '/auth/signup', accept), 401)
    assert.equal((await owner.read(settings)).families, 0)
    assert.equal(await status(ana, 'POST', '/auth/signup', accept), 200)
    assert.deepEqual(await ana.read('/api/me').then((m) => [m.role, m.hosted, m.owner]), ['parent', true, undefined])
    assert.deepEqual((await ana.read('/api/state')).children, [])
    assert.equal(await status(ana, 'POST', settings, { open: false }), 404, 'another family closed registrations')

    step('families: each one sees and changes only its own')
    const { who: rui } = await as('rui')
    assert.equal(await status(rui, 'POST', '/auth/signup', accept), 200)
    const kid = await pairChild(ana, lab.url, 'zaruk', 5)
    const other = await pairChild(rui, lab.url, 'nevira', 3)
    const { taskId } = await ana.cmd({ type: 'startTask', childId: kid.childId, task: { name: 'Get dressed', durationMs: 300_000, value: 2 } })
    for (const who of [owner, rui, own.child, other.child]) {
      const state = JSON.stringify(await who.read('/api/state'))
      assert.ok(!state.includes(kid.childId) && !state.includes('zaruk') && !state.includes(taskId), 'a family saw another')
      for (const path of [`/api/ledger?child=${kid.childId}`, `/api/history?child=${kid.childId}`, `/api/task?id=${taskId}`, `/api/stats?child=${kid.childId}`]) {
        const r = await who.call('GET', path)
        assert.ok(r.status === 404 || r.status === 403, `${path} answered ${r.status}`)
      }
      for (const cmd of [{ type: 'cancel', taskId, version: 1 }, { type: 'adjust', childId: kid.childId, delta: 50, note: '' }, { type: 'revokeDevice', deviceId: kid.deviceId }, { type: 'declare', taskId, attempt: 1, declarationId: crypto.randomUUID(), tapAt: Date.now(), delayMs: 0 }]) {
        const r = await (await who.call('POST', '/api/commands', { key: crypto.randomUUID(), cmd })).json()
        assert.ok(['notFound', 'forbidden'].includes(r.error?.code), `${cmd.type} at another family: ${JSON.stringify(r)}`)
      }
    }
    assert.ok(!JSON.stringify(await rui.read('/api/export')).includes(kid.childId))
    assert.deepEqual(await Promise.all([balance(owner, own.childId), balance(ana, kid.childId), balance(rui, other.childId)]), [7, 5, 3])
    assert.equal((await kid.child.read('/api/state')).child?.active?.id ?? taskId, taskId)
    // The same account comes back to the same family; a cookie moved to another family is worth nothing.
    assert.equal((await as('ana')).hash, '')
    const [payload, mac] = /xkt_session=([^;]+)/.exec(ana.cookie())[1].split('.')
    const moved = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), f: undefined })).toString('base64url')
    assert.equal((await (await fetch(`${lab.url}/api/me`, { headers: { Cookie: `xkt_session=${moved}.${mac}` } })).json()).role, null)

    step('families: a registered family gets its alerts')
    const phone = lab.pushDevice('hosted')
    assert.equal(await status(other.child, 'POST', '/api/push', { subscription: phone.subscription }), 200)
    await rui.cmd({ type: 'startTask', childId: other.childId, task: { name: 'Tidy the bedroom', durationMs: 300_000, value: 1 } })
    await until('start alert', () => lab.pushes.find((p) => p.device === 'hosted' && p.message.kind === 'start'))

    step('families: the screens, from accepting the terms to erasing everything')
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    const shot = async (page, name) => process.env.LAB_SHOTS && page.screenshot({ path: `${process.env.LAB_SHOTS}/families-${name}.png`, fullPage: true })
    try {
      const wrong = []
      const open = async (path, who, locale = 'pt-PT') => {
        const ctx = await browser.newContext({ locale, viewport: { width: 375, height: 812 } })
        if (who) await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.on('pageerror', (e) => wrong.push(e.message))
        page.setDefaultTimeout(PATIENCE)
        await page.goto(lab.url + path)
        return page
      }
      const fits = async (page, name) => assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} is too wide`)
      const landing = await open('/pt/')
      await landing.locator('.hero .btn', { hasText: 'Criar a minha família' }).waitFor()
      assert.ok(!(await landing.getByText('De momento, não é possível').isVisible()))
      const start = await open('/app/')
      await start.getByText('É a primeira vez?').waitFor()
      await shot(start, 'start')
      await Promise.all(['/privacy/', '/terms/', '/pt/privacy/', '/pt/terms/'].map(async (path) => {
        const page = await open(path)
        await page.locator('h1').waitFor()
        await fits(page, path)
        if (path.startsWith('/pt/')) await shot(page, path.split('/')[2])
      }))

      const { who: eva } = await as('eva')
      const page = await open('/app/#/welcome', eva)
      const create = page.getByRole('button', { name: 'Criar a minha família' })
      await create.waitFor()
      await fits(page, 'the welcome screen')
      await shot(page, 'welcome')
      assert.ok(await create.isDisabled())
      await page.getByLabel('Sou maior de idade').check()
      await page.getByLabel('Aceito os termos').check()
      await create.click()
      await page.getByRole('link', { name: 'Definições' }).first().click()
      await page.getByRole('link', { name: /^👤|Conta/ }).click()
      await page.getByLabel('Para confirmar, escreve APAGAR').fill('apagar')
      await fits(page, 'the account screen')
      await shot(page, 'account')
      assert.equal((await owner.read(settings)).families, 3)
      await page.getByRole('button', { name: 'Apagar tudo' }).click()
      await page.getByText('É a primeira vez?').waitFor()
      assert.equal((await owner.read(settings)).families, 2)

      const mine = await open('/app/#/settings', owner)
      await mine.getByRole('link', { name: /New families/ }).waitFor()
      assert.equal(await mine.getByText('Privacy and erasing the account').count(), 0)
      await mine.getByRole('link', { name: /New families.*Registrations open/ }).waitFor()
      await mine.getByRole('link', { name: /What’s new.*\d\d\/\d\d\/\d{4}/ }).waitFor()
      await shot(mine, 'settings-owner')
      await mine.getByRole('link', { name: /New families/ }).click()
      await mine.getByText('2 of 50 families').waitFor()
      await shot(mine, 'registrations')
      await mine.getByRole('button', { name: 'Close registrations' }).click()
      await mine.getByRole('button', { name: 'Open registrations' }).waitFor()
      assert.deepEqual(await owner.read('/api/registrations'), { open: false })
      await mine.goBack()
      await mine.getByRole('link', { name: /New families.*Registrations closed/ }).waitFor()
      assert.deepEqual(wrong, [])
    } finally {
      await browser.close()
    }

    step('families: erasing one ends its devices and leaves the others as they were')
    assert.equal(await status(owner, 'POST', '/api/account/erase', { confirm: true }), 403)
    assert.equal(await status(kid.child, 'POST', '/api/account/erase', { confirm: true }), 403)
    assert.equal(await status(ana, 'POST', '/api/account/erase', {}), 400)
    const again = (await as('ana')).who // a second device of the same parent
    assert.equal(await status(ana, 'POST', '/api/account/erase', { confirm: true }), 200)
    for (const who of [ana, again, kid.child]) assert.equal((await who.read('/api/me')).role, null)
    assert.equal(await status(again, 'GET', '/api/state'), 401)
    assert.match((await as('ana')).hash, /error=signupsClosed/, 'an erased account still had a family')
    assert.equal((await as('rui')).hash, '', 'closing registrations kept out a registered family')
    assert.deepEqual(await Promise.all([balance(owner, own.childId), balance(rui, other.childId)]), [7, 3])

    step('families: wrong codes and floods are stopped')
    const guess = () => status(client(lab.url), 'POST', '/api/pair', { code: 'WRONG234' })
    for (let i = 0; i < 10; i++) assert.equal(await guess(), 400)
    assert.equal(await guess(), 429)
    const flood = await Promise.all(Array.from({ length: 320 }, () => fetch(`${lab.url}/api/registrations`).then(async (r) => (await r.text(), r.status))))
    assert.ok(flood.includes(429), 'a flood was not stopped')
  }, { limits: true })

const waitingPart = (build) =>
  part(build, 1, async (lab) => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
    try {
      const parent = client(lab.url)
      await googleSignIn(lab, parent)
      const { child } = await pairChild(parent, lab.url, 'zaruk', 5)
      /** A phone where `slow` answers after `ms` (null: only when told to, so a busy computer cannot end the wait early), or as `answer` says; notes every phrase shown. */
      const open = async (who, slow, ms, { answer = (r) => r.continue(), route = '/', still = false, ...options } = {}) => {
        const ctx = await browser.newContext({ locale: 'pt-PT', viewport: { width: 375, height: 812 }, serviceWorkers: 'block', ...options })
        await signedInAs(ctx, lab, who)
        const page = await ctx.newPage()
        page.setDefaultTimeout(PATIENCE)
        if (still) {
          await page.clock.install()
          await page.clock.pauseAt(Date.now() + 60_000) // ahead enough for a busy computer
        }
        await page.addInitScript(() => {
          window.labWords = []
          new MutationObserver(() => {
            const w = document.querySelector('.loading .word')?.textContent
            if (w && w !== window.labWords.at(-1)) window.labWords.push(w)
          }).observe(document, { childList: true, subtree: true, characterData: true })
        })
        let release
        const told = new Promise((ok) => (release = ok))
        await page.route(`**${slow}*`, async (r) => {
          await (ms === null ? told : new Promise((ok) => setTimeout(ok, ms)))
          await answer(r).catch(() => undefined) // the page may have closed
        })
        await page.goto(`${lab.url}/#${route}`)
        return { page, release, words: () => page.evaluate(() => window.labWords) }
      }
      const gone = (page) => page.locator('.loading').waitFor({ state: 'detached' })

      step('waiting: a long wait changes its words, in both languages; a short one says only the first')
      await Promise.all([
        ...[[child, 'pt-PT', 'A carregar…'], [parent, 'en-US', 'Loading…']].map(async ([who, locale, first]) => {
          const { page, release, words } = await open(who, '/api/me', null, { locale })
          await page.locator('.loading').waitFor()
          await page.waitForTimeout(3500)
          assert.equal(await page.locator('.loading [role=status]').innerText(), first, 'a screen reader heard another phrase')
          assert.equal(await page.locator('.loading .word').getAttribute('aria-hidden'), 'true')
          if (process.env.LAB_SHOTS) await page.screenshot({ path: `${process.env.LAB_SHOTS}/waiting-${locale}.png` })
          release()
          await gone(page)
          const seen = await words()
          assert.equal(seen[0], first)
          assert.ok(seen.length >= 3, `phrases shown: ${seen.join(' ')}`)
        }),
        (async () => {
          // On a clock of its own, so a busy computer does not turn a short wait into a long one.
          const { page, words } = await open(child, '/api/me', null, { still: true })
          await page.locator('.loading').waitFor()
          await page.clock.runFor(1400)
          assert.deepEqual(await words(), ['A carregar…'])
          await page.clock.runFor(200)
          assert.equal((await words()).length, 2)
        })(),
        ...[['/api/ledger', '/ledger'], ['/api/stats', '/progress']].map(async ([slow, route]) => {
          const { page, release, words } = await open(parent, slow, null, { route })
          await page.locator('.loading').waitFor()
          await until(`${route} to change its words`, async () => (await words()).length >= 2)
          release()
          await gone(page)
        }),
        (async () => {
          const { page } = await open(child, '/api/me', null, { reducedMotion: 'reduce', still: true })
          await page.locator('.loading').waitFor()
          await page.clock.runFor(1600)
          // Read in one go: each phrase is a new element, and one already gone has no style.
          const [spin, word] = await page.evaluate(() => ['.spin', '.word'].map((c) => getComputedStyle(document.querySelector(`.loading ${c}`))).map((s) => [s.animationName, s.animationDuration]))
          assert.match(spin[0], /spin/)
          assert.equal(spin[1], '4s')
          assert.equal(word[0], 'none', 'the words moved with reduced motion')
        })(),
      ])

      step('waiting: the phrases never hide a failure or a lost network')
      await Promise.all([
        [(r) => r.fulfill({ status: 500, json: {} }), 'Não é possível contactar o servidor agora'],
        [(r) => r.abort('internetdisconnected'), 'Sem ligação'],
      ].map(async ([answer, says]) => {
        const { page, words } = await open(child, '/api/state', 100, { answer })
        await page.getByRole('status').filter({ hasText: says }).waitFor()
        const before = await words()
        await page.waitForTimeout(1800)
        assert.equal(await page.locator('.loading').count(), 0)
        assert.deepEqual(await words(), before)
      }))
    } finally {
      await browser.close()
    }
  })

const PARTS = { waiting: waitingPart, families: familiesPart, landing: landingPart, signin: signInPart, alerts: alertsPart, restore: restorePart, session: sessionPart, screen: screenPart, update: updatePart, layout: layoutPart, onetap: oneTapPart, organize: organizePart, library: libraryPart, settings: settingsPart, child: childPart, exchange: exchangePart, first: firstPart }

export async function labTests(build, names = Object.keys(PARTS)) {
  const results = await Promise.allSettled(names.map((n) => PARTS[n](build)))
  const failed = results.filter((r) => r.status === 'rejected')
  for (const f of failed) console.error(f.reason)
  if (failed.length) throw new Error(`${failed.length} lab part(s) failed`)
  console.log('LAB OK')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const build = await buildLab()
  try {
    await labTests(build, process.argv.length > 2 ? process.argv.slice(2) : undefined)
  } finally {
    await build.remove()
  }
}
