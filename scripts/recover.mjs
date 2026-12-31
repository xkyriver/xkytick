// Recovers a family from Cloudflare's 30-day history (SETUP.md, "Recovery"):
//
//   npm run recover -- <downloaded.sqlite> <copy.json>
//
// Reads the downloaded database and writes the copy that Settings → Data
// restores. It contacts nobody and changes neither the file nor the live family.

import { writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const [from, to] = process.argv.slice(2)
try {
  if (!from || !to) throw new Error('use: npm run recover -- <downloaded.sqlite> <copy.json>')
  // The repository is public: a family's data must never sit where it could be committed.
  if (resolve(to).startsWith(ROOT + sep)) throw new Error('write the copy outside the project folder')
  const { module } = await runnerImport(`${ROOT}/src/server/recover.ts`, { configFile: false, logLevel: 'error' })
  const r = module.recover(resolve(from))
  // Never over another file, and readable only by whoever runs this.
  writeFileSync(resolve(to), JSON.stringify(r.copy), { flag: 'wx', mode: 0o600 })
  console.log(`Last change of a balance: ${r.lastMovement === null ? 'none' : new Date(r.lastMovement).toISOString()}`)
  for (const c of r.children) console.log(`Child ${c.guardian}: ${c.balance} points`)
  console.log(`${r.tasks} tasks. Restored into an empty family in memory: balances and history add up.`)
  console.log(`Copy written to ${resolve(to)}. Delete it, and the downloaded file, once the family is back.`)
} catch (e) {
  console.error(`Nothing was written: ${e instanceof Error ? e.message : e}`)
  process.exitCode = 1
}
