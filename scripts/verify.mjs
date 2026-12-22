// Every automatic check, with nothing to prepare: types, unit tests, the
// end-to-end run and the whole-system tests, side by side in the lab.
// Leaves no server or data behind. `npm run verify`

import { spawn } from 'node:child_process'
import { labTests } from './lab-test.mjs'
import { buildLab, startLab } from './lab.mjs'

const started = Date.now()

/** Runs a command; its output is shown only when it fails. */
const run = (cmd, args) =>
  new Promise((ok, no) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('error', no)
    p.on('close', (code) => (code === 0 ? ok() : no(new Error(out))))
  })

let failed = false
const check = async (name, work) => {
  try {
    await work
    console.log(`ok      ${name}`)
  } catch (e) {
    failed = true
    console.error(`FAILED  ${name}\n${e.message}`)
  }
}

const build = await buildLab()
let lab
try {
  lab = await startLab(build, { devLogin: true })
  await Promise.all([
    check('types', run('npm', ['run', 'check'])),
    check('unit tests', run('npx', ['vitest', 'run'])),
    check('end to end', run(process.execPath, ['scripts/e2e.mjs', lab.url])),
    check('whole system (sign-in, alerts, restore)', labTests(build)),
  ])
} finally {
  await lab?.stop()
  await build.remove()
}
console.log(`${failed ? 'VERIFY FAILED' : 'VERIFY OK'} in ${Math.round((Date.now() - started) / 1000)} s`)
process.exitCode = failed ? 1 : 0
