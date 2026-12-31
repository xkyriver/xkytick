// A family brought back from the database Cloudflare had at an earlier moment.

import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Engine } from './engine'
import { recover } from './recover'
import { nodeDb } from './sqlite-node'
import { breakfast, dress, family, MIN, teeth } from './testkit'

let dir: string
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'xkytick-recover-test-'))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** The family's file as it is now. */
function download(f: ReturnType<typeof family>, name = 'family.sqlite') {
  const file = join(dir, name)
  f.db.run('VACUUM INTO ?', file)
  return file
}

function lived() {
  const f = family()
  const { childId, C } = f.addChild()
  const { taskId } = f.ok(f.P, { type: 'startTask', childId, task: breakfast })
  f.advance(2 * MIN)
  f.ok(f.P, { type: 'evaluate', taskId, version: f.active(childId).version, decision: 'approve' })
  f.ok(f.P, { type: 'adjust', childId, delta: 3, note: '' })
  f.ok(f.P, { type: 'schedule', childId, kind: 'task', task: dress, date: '2026-12-22', time: '09:00' })
  f.ok(f.P, { type: 'startTask', childId, task: teeth })
  return { f, childId, C }
}

describe('recovering a family from an earlier moment', () => {
  it('gives back balances, history and what was running, and leaves the file as it was', () => {
    const { f, childId } = lived()
    const balance = f.e.balance(childId)
    const ledger = f.e.ledger(f.P, childId, null)
    const file = download(f)
    const bytes = readFileSync(file)
    // What happens next is the mistake to undo.
    f.ok(f.P, { type: 'eraseChild', childId })

    const r = recover(file, f.now)
    expect(readFileSync(file).equals(bytes)).toBe(true)
    expect(r).toMatchObject({ children: [{ balance }], tasks: 2, lastMovement: ledger.rows[0].at })

    const other = family({ start: f.now })
    other.e.importData(JSON.parse(JSON.stringify(r.copy)))
    expect(other.e.balance(childId)).toBe(balance)
    expect(other.e.ledger(other.P, childId, null).rows).toEqual(ledger.rows)
    expect(other.active(childId).state).toBe('running')
    expect(other.parentState().schedules).toHaveLength(1)
  })

  it('brings back no device, session or alert address: access taken away stays so', () => {
    const { f } = lived()
    const text = JSON.stringify(recover(download(f), f.now).copy)
    for (const { id } of f.db.all<{ id: string }>('SELECT id FROM devices')) expect(JSON.parse(text).tables.devices, id).toBeUndefined()
    expect(text).not.toContain('web.push.apple.com')
    expect(text).not.toContain('google-sub-parent')
  })

  it('reads changes that are still beside the main file', () => {
    const { f, childId } = lived()
    const live = nodeDb(download(f))
    try {
      live.all('PRAGMA journal_mode = WAL')
      const e = new Engine(live, { now: () => f.now, online: () => false })
      expect(e.execute(f.P, 'late-change', { type: 'adjust', childId, delta: 4, note: '' })).toHaveProperty('ok')
      for (const end of ['', '-wal']) copyFileSync(join(dir, `family.sqlite${end}`), join(dir, `taken.sqlite${end}`))
      expect(recover(join(dir, 'taken.sqlite'), f.now).children[0].balance).toBe(f.e.balance(childId) + 4)
    } finally {
      live.close()
    }
  })

  it('refuses a moment without a family, one without children, and a history that does not add up', () => {
    const empty = join(dir, 'empty.sqlite')
    nodeDb(empty).close()
    expect(() => recover(empty)).toThrow(/no family/)

    expect(() => recover(download(family(), 'new.sqlite'))).toThrow(/no children/)

    const { f, childId } = lived()
    f.db.run('UPDATE movements SET delta = delta + 1 WHERE child_id = ? AND seq = 2', childId)
    expect(() => recover(download(f, 'wrong.sqlite'), f.now)).toThrow(/does not add up/)
  })
})
