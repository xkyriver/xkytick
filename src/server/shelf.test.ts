// Order and groups of the saved tasks and routines on the parent's Today screen.
import { describe, expect, it } from 'vitest'
import type { ParentState, Shelf } from '../lib/protocol'
import { arrange, dissolve, fromRows, groupOf, intoGroup, moveRow, places, step, type Row } from '../lib/shelf'
import { Engine } from './engine'
import { nodeDb } from './sqlite-node'
import { family } from './testkit'

const row = (k: string): Row => (k === k.toUpperCase() ? { key: k, kind: 'group', name: k } : { key: k, kind: 'entry', entry: {} as never })
const rows = (s: string) => [...s].map(row)
const keys = (r: Row[] | null) => r && r.map((x) => x.key).join('')

describe('Shelf · organising', () => {
  it('moves an entry anywhere, across groups', () => {
    expect(keys(moveRow(rows('abGcd'), 0, 5))).toBe('bGcda')
    expect(keys(moveRow(rows('abGcd'), 4, 0))).toBe('dabGc')
    expect(keys(moveRow(rows('abGcd'), 1, 1))).toBe('abGcd')
    expect(keys(step(rows('abGcd'), 1, 1))).toBe('aGbcd')
    expect(keys(step(rows('aGb'), 2, -1))).toBe('abG')
    expect(step(rows('ab'), 0, -1)).toBeNull()
    expect(step(rows('ab'), 1, 1)).toBeNull()
  })
  it('moves a group with what it holds, never into another group or above the loose ones', () => {
    expect(places(rows('aGbcHd'), 4)).toEqual([1, 4, 6])
    expect(keys(step(rows('aGbcHd'), 4, -1))).toBe('aHdGbc')
    expect(keys(step(rows('aGbcHd'), 1, 1))).toBe('aHdGbc')
    expect(step(rows('aGbcHd'), 1, -1)).toBeNull()
    expect(step(rows('aGbcHd'), 4, 1)).toBeNull()
  })
  it('puts an entry in a chosen group, and dissolves a group without losing entries', () => {
    expect(keys(intoGroup(rows('abGcHd'), 0, 'G'))).toBe('bGcaHd')
    expect(keys(intoGroup(rows('abGcHd'), 5, null))).toBe('abdGcH')
    expect(groupOf(rows('abGcHd'), 3)).toBe('G')
    expect(groupOf(rows('abGcHd'), 1)).toBeNull()
    expect(keys(dissolve(rows('aGbcHd'), 1))).toBe('abcHd')
    expect(keys(dissolve(rows('aGbcHd'), 4))).toBe('adGbc')
    expect(fromRows(rows('aGbH'))).toEqual({ loose: ['a'], groups: [{ id: 'G', name: 'G', items: ['b'] }, { id: 'H', name: 'H', items: [] }] })
  })
})

const setup = () => {
  const f = family()
  const add = (name: string) => `task:${f.ok(f.P, { type: 'saveTemplate', name, durationMs: 60_000, value: 1 }).templateId}`
  const [a, b, c] = ['Missão 1', 'Missão 2', 'Missão 3'].map(add)
  const r = `routine:${f.ok(f.P, { type: 'saveRoutine', name: 'Rotina 1', steps: [{ name: 'teeth', durationMs: 60_000, value: 1 }] }).routineId}`
  const state = () => f.e.state(f.P) as ParentState
  const seen = () => {
    const { loose, groups } = arrange(state().settings.shelf, state())
    return [loose.map((e) => e.ref), ...groups.map((g) => [g.name, ...g.entries.map((e) => e.ref)])]
  }
  const save = (loose: string[], groups: Shelf['groups'], rev = state().settings.shelf.rev) => ({ type: 'setShelf', rev, loose, groups }) as const
  return { f, a, b, c, r, add, state, seen, save }
}

describe('Shelf · kept by the server', () => {
  it('keeps order and groups; without any, the list is as before', () => {
    const { f, a, b, c, r, seen, save } = setup()
    expect(seen()).toEqual([[r, a, b, c]])
    f.ok(f.P, save([c], [{ id: 'g1', name: ' Manhã ', items: [b, r] }]))
    expect(seen()).toEqual([[c, a], ['Manhã', b, r]])
  })
  it('a new entry is loose, a removed one disappears, and editing keeps the place', () => {
    const { f, a, b, c, r, add, seen, save } = setup()
    f.ok(f.P, save([a], [{ id: 'g1', name: 'Casa', items: [b, c, r] }]))
    const d = add('Missão 4')
    f.ok(f.P, { type: 'archiveTemplate', id: c.slice(5) })
    f.ok(f.P, { type: 'saveTemplate', id: b.slice(5), name: 'Mission 9', durationMs: 60_000, value: 1 })
    expect(seen()).toEqual([[a, d], ['Casa', b, r]])
  })
  it('refuses a second device that did not see the last change', () => {
    const { f, a, b, seen, save } = setup()
    const late = save([b], [])
    f.ok(f.P, save([a], []))
    const now = seen()
    expect(f.err(f.P, late)).toBe('shelfChanged')
    expect(seen()).toEqual(now)
  })
  it('refuses odd input, drops repeated and unknown entries, and is the parent’s only', () => {
    const { f, a, b, state, save } = setup()
    expect(f.err(f.P, save([], [{ id: 'g1', name: ' ', items: [] }]))).toBe('nameInvalid')
    expect(f.err(f.P, save([], [{ id: 'g1', name: 'Escola', items: [] }, { id: 'g1', name: 'Casa', items: [] }]))).toBe('badRequest')
    expect(f.err(f.P, save([], [{ id: '<x>', name: 'Escola', items: [] }]))).toBe('badRequest')
    expect(f.err(f.P, { ...save([], []), loose: 'x' } as never)).toBe('badRequest')
    f.ok(f.P, save([a, a, 'task:none', 7 as never], [{ id: 'g1', name: 'Escola', items: [a, b] }]))
    expect(state().settings.shelf).toEqual({ rev: 1, loose: [a], groups: [{ id: 'g1', name: 'Escola', items: [b] }] })
    const { C } = f.addChild('zaruk', 0)
    expect(f.err(C, save([], []))).toBe('forbidden')
    expect(JSON.stringify(f.childState(C))).not.toContain('shelf')
  })
  it('goes with a copy of the family, and other settings do not touch it', () => {
    const { f, a, b, save } = setup()
    f.addChild('zaruk', 0)
    f.ok(f.P, save([b], [{ id: 'g1', name: 'Escola', items: [a] }]))
    f.ok(f.P, { type: 'setSettings', warn30: false })
    const e = new Engine(nodeDb(), { now: () => Date.now() })
    e.init()
    e.importData(JSON.parse(JSON.stringify(f.e.exportData())))
    expect(e.settings().shelf).toEqual(f.e.settings().shelf)
    expect(e.settings().shelf.groups[0].items).toEqual([a])
  })
})
