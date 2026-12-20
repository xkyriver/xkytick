// Every interface string must have a European Portuguese translation with the
// same placeholders, so no screen shows half English to a pt-PT device.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PT } from './pt'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(svelte|ts)$/.test(f) && !f.endsWith('.test.ts') ? [p] : []
  })
}

const call = /\bt\(\s*'((?:[^'\\]|\\.)*)'/g
const used = new Set<string>()
for (const f of files(join(__dirname, '..', '..'))) {
  if (f.includes(`${join('src', 'server')}`) || f.includes(join('src', 'domain'))) continue
  for (const m of readFileSync(f, 'utf8').matchAll(call)) used.add(m[1].replace(/\\'/g, "'"))
}

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')

describe('pt-PT dictionary', () => {
  it('finds the interface strings', () => {
    expect(used.size).toBeGreaterThan(300)
  })
  it('translates every string used in t()', () => {
    expect([...used].filter((s) => !(s in PT))).toEqual([])
  })
  it('keeps the same placeholders', () => {
    expect(Object.entries(PT).filter(([en, pt]) => holes(en) !== holes(pt)).map(([en]) => en)).toEqual([])
  })
  it('has no unused entries', () => {
    expect(Object.keys(PT).filter((k) => !used.has(k))).toEqual([])
  })
})
