// The directory of an installation open to other families: which family belongs
// to which Google account, which family an open pairing code leads to, and
// whether new families may register. It never holds a name, an address, a
// profile or a task: those live only in each family's own database.
// Plain logic over `Db`, so the tests run it on node:sqlite.

import { createHash, randomBytes } from 'node:crypto'
import { DomainError, one, type Db } from './db'

/** Wrong pairing codes one connection may try in the window. */
export const PAIR_TRIES = 10
export const PAIR_WINDOW_MS = 15 * 60_000
/** Families one connection may create in a day. */
export const SIGNUPS_PER_DAY = 5
const DAY_MS = 86_400_000
/** How long an attempt is kept, by its kind: the privacy policy says a day at most. */
const KEPT = { signup: DAY_MS, pair: PAIR_WINDOW_MS }

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS accounts (account TEXT PRIMARY KEY, family TEXT NOT NULL, created_at INTEGER NOT NULL, terms TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, family TEXT NOT NULL, expires_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS tries (kind TEXT NOT NULL, source TEXT NOT NULL, at INTEGER NOT NULL);
`

export interface Registrations {
  open: boolean
  families: number
  max: number
}

export class Directory {
  constructor(
    private db: Db,
    private now: () => number,
  ) {}

  init(): void {
    for (const s of SCHEMA.split(';')) if (s.trim()) this.db.run(s)
  }

  // ── What is kept only for a while ─────────────────────────────────────────

  /** Erases attempts and codes past their time, whether or not anyone tries again. */
  purge(): void {
    for (const [kind, windowMs] of Object.entries(KEPT)) this.db.run('DELETE FROM tries WHERE kind = ? AND at <= ?', kind, this.now() - windowMs)
    this.db.run('DELETE FROM codes WHERE expires_at <= ?', this.now())
  }

  /** When the next of them is due to go, or null when nothing is waiting. */
  nextPurge(): number | null {
    const times = Object.entries(KEPT).map(([kind, windowMs]) => {
      const at = one<{ t: number | null }>(this.db, 'SELECT MIN(at) AS t FROM tries WHERE kind = ?', kind)!.t
      return at === null ? null : at + windowMs
    })
    times.push(one<{ t: number | null }>(this.db, 'SELECT MIN(expires_at) AS t FROM codes')!.t)
    const due = times.filter((t) => t !== null)
    return due.length ? Math.min(...due) : null
  }

  // ── Registrations ─────────────────────────────────────────────────────────

  registrations(max: number): Registrations {
    return {
      open: one<{ v: string }>(this.db, "SELECT v FROM settings WHERE k = 'open'")?.v === 'yes',
      families: one<{ n: number }>(this.db, 'SELECT COUNT(*) AS n FROM accounts')!.n,
      max,
    }
  }

  setOpen(open: boolean): void {
    this.db.run("INSERT INTO settings (k, v) VALUES ('open', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", open ? 'yes' : 'no')
  }

  /** The family of a Google account (its stable id, kept only as a hash). */
  familyOf(sub: string): string | null {
    return one<{ family: string }>(this.db, 'SELECT family FROM accounts WHERE account = ?', sha256(sub))?.family ?? null
  }

  /** Gives an account its family. Asked again, it returns the same one. */
  register(sub: string, terms: string, source: string, max: number): string {
    return this.db.tx(() => {
      const known = this.familyOf(sub)
      if (known) return known
      const r = this.registrations(max)
      if (!r.open) throw new DomainError('signupsClosed')
      if (r.families >= max) throw new DomainError('signupsFull')
      if (this.count('signup', source) >= SIGNUPS_PER_DAY) throw new DomainError('tooManyAttempts')
      this.note('signup', source)
      const family = `f_${randomBytes(16).toString('hex')}`
      this.db.run('INSERT INTO accounts (account, family, created_at, terms) VALUES (?, ?, ?, ?)', sha256(sub), family, this.now(), terms)
      return family
    })
  }

  /** Forgets an erased family. */
  remove(family: string): void {
    this.db.tx(() => {
      this.db.run('DELETE FROM accounts WHERE family = ?', family)
      this.db.run('DELETE FROM codes WHERE family = ?', family)
    })
  }

  // ── Pairing codes ─────────────────────────────────────────────────────────

  putCode(code: string, family: string, expiresAt: number): void {
    this.db.tx(() => {
      this.purge()
      this.db.run('INSERT INTO codes (code, family, expires_at) VALUES (?, ?, ?) ON CONFLICT (code) DO UPDATE SET family = excluded.family, expires_at = excluded.expires_at', sha256(code), family, expiresAt)
    })
  }

  /**
   * The family an open code leads to. Wrong codes count against the connection
   * that tried them, never against a family: nobody can block another family.
   */
  findCode(code: string, source: string): string {
    if (this.count('pair', source) >= PAIR_TRIES) throw new DomainError('tooManyAttempts')
    const c = one<{ family: string }>(this.db, 'SELECT family FROM codes WHERE code = ? AND expires_at > ?', sha256(code), this.now())
    if (c) return c.family
    this.db.tx(() => this.note('pair', source))
    throw new DomainError('codeInvalid')
  }

  // ── Limits by connection ──────────────────────────────────────────────────

  private count(kind: keyof typeof KEPT, source: string): number {
    return one<{ n: number }>(this.db, 'SELECT COUNT(*) AS n FROM tries WHERE kind = ? AND source = ? AND at > ?', kind, source, this.now() - KEPT[kind])!.n
  }

  private note(kind: keyof typeof KEPT, source: string): void {
    this.purge()
    this.db.run('INSERT INTO tries (kind, source, at) VALUES (?, ?, ?)', kind, source, this.now())
  }
}
