// Turns a family's database, as Cloudflare had it at some moment of the last
// 30 days, into the copy the app already knows how to restore. It works on its
// own copy of the file and restores the result into an empty family in memory
// first: whatever comes out of here is known to go back in. Run by
// scripts/recover.mjs; not part of the Worker.

import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DomainError, one } from './db'
import { Engine } from './engine'
import { nodeDb } from './sqlite-node'

export interface Recovered {
  copy: ReturnType<Engine['exportData']>
  /** The latest change of a balance: tells whether the moment asked for is the right one. */
  lastMovement: number | null
  children: { guardian: string; balance: number }[]
  tasks: number
}

const balances = (e: Engine) =>
  Object.fromEntries(e.exportData().tables.children.map((c) => [String(c.id), e.balance(String(c.id))]))

export function recover(file: string, now = Date.now()): Recovered {
  const dir = mkdtempSync(join(tmpdir(), 'xkytick-recover-'))
  try {
    const work = join(dir, 'family.sqlite')
    copyFileSync(file, work)
    // Changes not folded into the main file yet travel beside it.
    if (existsSync(`${file}-wal`)) copyFileSync(`${file}-wal`, `${work}-wal`)
    const db = nodeDb(work)
    try {
      if (one<{ integrity_check: string }>(db, 'PRAGMA integrity_check')?.integrity_check !== 'ok') throw new Error('the file is damaged')
      if (!one(db, "SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'meta'")) throw new Error('there is no family in this file: it was not registered yet, or already erased, at that moment')
      const deps = { now: () => now, online: () => false }
      const old = new Engine(db, deps)
      old.init() // brings an older schema up to date, in the working copy only
      const copy = old.exportData()
      if (copy.tables.children.length === 0) throw new Error('the family has no children in this file: there is nothing to restore')

      const trial = nodeDb()
      try {
        const fresh = new Engine(trial, deps)
        fresh.init()
        if (old.hosted()) fresh.setHosted()
        try {
          fresh.importData(structuredClone(copy))
        } catch (e) {
          throw e instanceof DomainError ? new Error(`the app would refuse this copy (${e.code}): its history does not add up. Try an earlier moment`) : e
        }
        if (JSON.stringify(balances(fresh)) !== JSON.stringify(balances(old))) throw new Error('the balances changed on the way back')
      } finally {
        trial.close()
      }
      const now_ = balances(old)
      return {
        copy,
        lastMovement: one<{ at: number | null }>(db, 'SELECT MAX(at) AS at FROM movements')!.at,
        children: copy.tables.children.map((c) => ({ guardian: String(c.nickname), balance: now_[String(c.id)] })),
        tasks: copy.tables.tasks.length,
      }
    } finally {
      db.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
