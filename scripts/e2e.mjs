// End-to-end check of one real task, with two browser profiles (parent on a
// desktop viewport, child on an iPhone X sized viewport) against `wrangler dev`.
// Uses the local DEV_LOGIN parent session and fictional names only.
//
//   npm run build && npm run dev:worker   (in another terminal, with a clean
//   local state: rm -rf .wrangler/state first; the test expects a new family)
//   CHROMIUM=/usr/bin/chromium node scripts/e2e.mjs [http://127.0.0.1:8796]
//
// Screenshots go to e2e-evidence/ (not committed).

import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const BASE = process.argv[2] || 'http://127.0.0.1:8796'
const OUT = new URL('../e2e-evidence/', import.meta.url)
await mkdir(OUT, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const errors = []
const shot = (page, name) => page.screenshot({ path: new URL(`${name}.png`, OUT).pathname, fullPage: true })
const step = (msg) => console.log(`• ${msg}`)

function watch(page, who) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${who}: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`))
}

const parentCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' })
const childCtx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-PT' })
const parent = await parentCtx.newPage()
const child = await childCtx.newPage()
watch(parent, 'parent')
watch(child, 'child')

try {
  step('parent signs in (local test session)')
  await parent.goto(BASE + '/app/')
  await parent.getByRole('button', { name: 'Local test: sign in as parent' }).click()
  await parent.getByRole('heading', { name: 'Welcome' }).waitFor()

  step('parent creates the profile with a guardian')
  await parent.getByRole('button', { name: 'Create profile' }).click()
  await parent.getByRole('button', { name: /Add child/ }).click()
  await parent.getByRole('radio', { name: /Zaruk/ }).click()
  await parent.getByLabel('Starting points').fill('5')
  await parent.getByRole('button', { name: 'Create' }).click()
  await parent.getByText('Profile created.').waitFor()

  step('parent opens the pairing code')
  await parent.getByRole('button', { name: 'Pair a device' }).click()
  const codeText = (await parent.locator('.pair .code').innerText()).replace(/\s/g, '')
  await shot(parent, '01-parent-pairing-code')

  step('child pairs with the code')
  await child.goto(BASE + '/app/')
  await child.getByRole('button', { name: 'Emparelhar este aparelho' }).click()
  await child.getByLabel('Código').fill(codeText)
  await child.getByRole('button', { name: 'Emparelhar', exact: true }).click()
  await child.getByText('Os teus pais têm de confirmar este aparelho no ecrã deles.').waitFor()
  await shot(child, '02-child-waiting-confirmation')

  step('parent confirms the device')
  await parent.getByRole('button', { name: 'Confirm', exact: true }).click()
  await parent.getByText('Device confirmed.').waitFor()
  await child.getByRole('heading', { name: /^Olá/ }).waitFor({ timeout: 15000 })

  step('parent starts a 1-minute task worth 2 points')
  await parent.getByRole('link', { name: 'Today' }).click()
  await parent.getByRole('button', { name: /New task/ }).click()
  await parent.getByLabel('Task', { exact: true }).selectOption('teeth')
  await parent.getByLabel('Minutes').fill('1')
  await parent.getByLabel('Points (win or lose)').fill('2')
  await parent.getByRole('button', { name: 'Start', exact: true }).click()
  await parent.getByText('Task started.').waitFor()

  step('child sees the running task live')
  await child.getByRole('heading', { name: 'Lavar os dentes' }).waitFor({ timeout: 10000 })
  await child.waitForTimeout(2500)
  await shot(child, '03-child-running')
  await shot(parent, '04-parent-running')

  step('child taps “Já terminei!”')
  await child.getByRole('button', { name: 'Já terminei!' }).click()
  await child.getByText('Avisaste os teus pais').waitFor({ timeout: 10000 })
  await shot(child, '05-child-declared')

  step('parent reviews and approves')
  await parent.getByText('Waiting for your review').waitFor({ timeout: 10000 })
  await parent.waitForTimeout(800) // the buttons ignore presses just after they appear
  await shot(parent, '06-parent-review')
  await parent.getByRole('button', { name: /Approve/ }).click()
  await parent.getByText('Brush teeth approved: +2.').waitFor()

  step('child sees the result and the new balance')
  await child.getByText('+2', { exact: true }).waitFor({ timeout: 10000 })
  const balance = await child.locator('.balance strong').innerText()
  if (balance !== '7') throw new Error(`child balance is ${balance}, expected 7`)
  await shot(child, '07-child-result')

  step('parent checks the points history and progress')
  await parent.getByRole('link', { name: 'Points' }).click()
  await parent.getByRole('cell', { name: 'Brush teeth' }).waitFor()
  await shot(parent, '08-parent-ledger')
  await parent.getByRole('link', { name: 'Progress' }).click()
  await parent.getByRole('heading', { name: 'By task' }).waitFor()
  await shot(parent, '09-parent-progress')

  step('child cannot use parent commands')
  const forbidden = await child.evaluate(async () => {
    const r = await fetch('/api/commands', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: crypto.randomUUID(), cmd: { type: 'adjust', childId: 'x', delta: 100, note: '' } }) })
    return r.status
  })
  if (forbidden !== 403) throw new Error(`child adjust returned ${forbidden}`)

  step('child history and progress screens')
  await child.getByRole('button', { name: 'Histórico' }).click()
  await child.getByRole('cell', { name: 'Lavar os dentes' }).waitFor()
  await shot(child, '10-child-history')
  await child.getByRole('button', { name: 'Voltar' }).click()
  await child.getByRole('button', { name: 'Progresso' }).click()
  await child.getByRole('heading', { name: 'Últimos 7 dias' }).waitFor()
  await shot(child, '11-child-progress')

  step('parent corrects the review to neutral (balance back to 5)')
  await child.getByRole('button', { name: 'Voltar' }).click()
  await parent.getByRole('link', { name: 'Points' }).click()
  await parent.getByRole('button', { name: 'Brush teeth' }).click()
  await parent.getByRole('radio', { name: 'Neutral (0)' }).click()
  await parent.getByLabel('Reason for the correction (optional)').selectOption('checked')
  await parent.getByRole('button', { name: 'Save' }).click()
  await parent.getByText('Decision corrected.').waitFor()
  await child.locator('.balance strong', { hasText: '5' }).waitFor({ timeout: 10000 })
  await shot(parent, '12-parent-correction')

  step('parent runs the example routine: review and start the next step')
  await parent.getByRole('link', { name: 'Library' }).click()
  await parent.getByText('Bedtime', { exact: true }).waitFor() // a new family starts with ready-made routines
  await parent.getByRole('link', { name: 'Today' }).click()
  await parent.getByRole('heading', { name: 'Start or schedule a task' }).waitFor() // the library has buttons with the same names
  await parent.getByRole('button', { name: /Morning/ }).click()
  await parent.getByRole('button', { name: /Start routine/ }).click()
  await child.getByRole('heading', { name: 'Pequeno-almoço' }).waitFor({ timeout: 10000 })
  await child.getByText('Passo 1 de 4').waitFor()
  await parent.getByRole('button', { name: 'Review', exact: true }).click()
  await parent.getByRole('button', { name: 'Review and start the next' }).click()
  await child.getByRole('heading', { name: 'Lavar os dentes' }).waitFor({ timeout: 10000 })
  await shot(child, '13-child-routine-step-2')
  await parent.getByRole('button', { name: 'Cancel task' }).click()
  await parent.getByRole('button', { name: 'Yes' }).click()
  await child.getByRole('heading', { name: /^Olá/ }).waitFor({ timeout: 10000 })

  step('C10 · parent offline: a change is refused, never a false success')
  await parent.getByRole('link', { name: 'Points' }).click()
  await parentCtx.setOffline(true)
  await parent.getByLabel('Points', { exact: true }).fill('1')
  await parent.getByRole('button', { name: /Give/ }).click()
  await parent.getByText('No connection: nothing was changed.', { exact: false }).waitFor({ timeout: 10000 })
  await shot(parent, '14-parent-offline-refused')
  await parentCtx.setOffline(false)

  step('C04 · child offline while the parent starts a task; it converges on return')
  await childCtx.setOffline(true)
  await parent.getByRole('link', { name: 'Today' }).click()
  await parent.getByRole('button', { name: /New task/ }).click()
  await parent.getByLabel('Task', { exact: true }).selectOption('desk')
  await parent.getByLabel('Minutes').fill('5')
  await parent.getByRole('button', { name: 'Start', exact: true }).click()
  await parent.getByText('Task started.').waitFor({ timeout: 10000 })
  await child.waitForTimeout(1500)
  await childCtx.setOffline(false)
  await child.evaluate(() => window.dispatchEvent(new Event('online')))
  await child.getByRole('heading', { name: 'Arrumar a secretária' }).waitFor({ timeout: 15000 })
  const bal = await child.locator('.balance strong').innerText()
  // 5 + 2 from the approved routine step; the refused offline +1 must not appear.
  if (bal !== '7') throw new Error(`child balance after reconnect is ${bal}, expected 7`)

  console.log(errors.length ? `\nConsole errors:\n${errors.join('\n')}` : '\nNo console errors.')
  console.log('E2E OK')
} catch (e) {
  await shot(parent, 'fail-parent').catch(() => undefined)
  await shot(child, 'fail-child').catch(() => undefined)
  console.error('E2E FAILED:', e.message)
  if (errors.length) console.error(errors.join('\n'))
  process.exitCode = 1
} finally {
  await browser.close()
}
