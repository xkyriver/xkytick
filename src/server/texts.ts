// Turns every text a family once typed into an entry of the lists: names of
// children into guardians, tasks, routines and groups into the catalogue, notes
// into ready-made phrases. It runs once on an existing family (schema 4) and on
// every restored copy, which may be older or edited by hand. What is not on the
// lists is not kept: an unknown task becomes «Missão N», an unknown note goes.

import { DEVICE_KINDS } from '../lib/devices'
import { NOTES, ROUTINES, SHELF_GROUPS, TASKS, type List } from '../lib/catalogue'
import { GUARDIAN_IDS, isGuardian, type GuardianId } from '../lib/guardians'
import type { StepParams } from '../lib/protocol'
import { appRoutine } from '../lib/starters'
import { one, type Db } from './db'

type Convert = (v: unknown) => string

/** Known names keep their entry; each other name gets the first numbered one nobody uses. */
function converter(list: List, numbered: string, names: unknown[]): Convert {
  const known = new Map<string, string>()
  const key = (v: unknown) => String(v).trim().toLowerCase()
  const free = list.ids.filter((id) => new RegExp(`^${numbered}\\d+$`).test(id))
  const last = free[free.length - 1]
  for (const v of names) {
    const id = list.id(v)
    if (id && free.includes(id)) free.splice(free.indexOf(id), 1)
  }
  return (v) => {
    const id = list.id(v) ?? known.get(key(v)) ?? free.shift() ?? last
    known.set(key(v), id)
    return id
  }
}

const parse = (s: string): any => {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}
const list = (v: unknown): any[] => (Array.isArray(v) ? v : [])
const whole = (v: unknown, or: number): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : or)

export const deviceKind = (label: unknown): string => ((DEVICE_KINDS as readonly unknown[]).includes(label) ? String(label) : 'Browser')

export function convertTexts(db: Db): void {
  // ── Children ──
  const children = db.all<{ id: string; nickname: string }>('SELECT id, nickname FROM children ORDER BY created_at, id')
  const free = new Set<GuardianId>(GUARDIAN_IDS)
  const kept = new Set<string>()
  for (const c of children) if (isGuardian(c.nickname) && free.delete(c.nickname)) kept.add(c.id)
  for (const c of children) {
    const guardian = kept.has(c.id) ? c.nickname : ([...free][0] ?? GUARDIAN_IDS[0])
    free.delete(guardian as GuardianId)
    db.run("UPDATE children SET nickname = ?, avatar = '' WHERE id = ?", guardian, c.id)
  }

  // ── Tasks, routines and groups: the library first, so its names get the first numbers ──
  const routines = db.all<{ id: string; name: string; steps: string }>('SELECT id, name, steps FROM routines ORDER BY archived_at IS NOT NULL, created_at, id')
  const runs = db.all<{ id: string; name: string; steps: string }>('SELECT id, name, steps FROM runs ORDER BY created_at DESC, id')
  const schedules = db.all<{ id: string; kind: string; payload: string }>('SELECT id, kind, payload FROM schedules ORDER BY created_at DESC, id')
  const names = (sql: string) => db.all<{ name: string }>(sql).map((r) => r.name)
  const templateNames = names('SELECT name FROM templates ORDER BY archived_at IS NOT NULL, created_at, id')
  const taskNames = names('SELECT name FROM tasks GROUP BY name ORDER BY MAX(created_at) DESC')
  const labelNames = names("SELECT DISTINCT label AS name FROM movements WHERE origin LIKE 'task:%' OR origin LIKE 'close:task:%'")
  const inSteps = (rows: { steps: string }[]) => rows.flatMap((r) => list(parse(r.steps)).map((x) => x?.name))
  const payloads = schedules.map((s) => ({ ...s, p: parse(s.payload) ?? {} }))

  const allTasks = [
    ...templateNames,
    ...inSteps(routines),
    ...payloads.flatMap(({ kind, p }) => (kind === 'routine' ? list(p.steps).map((x) => x?.name) : [p.name])),
    ...taskNames,
    ...inSteps(runs),
    ...labelNames,
  ]
  const task = converter(TASKS, 'mission', allTasks)
  allTasks.forEach(task)
  const routineNames = [...routines.map((r) => r.name), ...payloads.flatMap(({ kind, p }) => (kind === 'routine' ? [p.name] : [])), ...runs.map((r) => r.name)]
  const routine = converter(ROUTINES, 'routine', routineNames)
  routineNames.forEach(routine)

  const step = (x: any): StepParams => ({ name: task(x?.name), durationMs: whole(x?.durationMs, 600_000), value: whole(x?.value, 1), templateId: typeof x?.templateId === 'string' ? x.templateId : null })
  const steps = (s: unknown) => JSON.stringify(list(s).map(step))

  for (const n of new Set(templateNames)) db.run("UPDATE templates SET name = ?, icon = '' WHERE name = ?", task(n), n)
  for (const n of new Set(taskNames)) db.run("UPDATE tasks SET name = ?, icon = '' WHERE name = ?", task(n), n)
  for (const n of labelNames) db.run("UPDATE movements SET label = ? WHERE label = ? AND (origin LIKE 'task:%' OR origin LIKE 'close:task:%')", task(n), n)
  db.run("UPDATE movements SET label = 'manual' WHERE NOT (origin LIKE 'task:%' OR origin LIKE 'close:task:%') AND label NOT IN ('manual', 'opening', 'exchange', 'reset')")
  for (const r of routines) db.run('UPDATE routines SET name = ?, steps = ? WHERE id = ?', routine(r.name), steps(parse(r.steps)), r.id)
  for (const r of runs) db.run('UPDATE runs SET name = ?, steps = ? WHERE id = ?', routine(r.name), steps(parse(r.steps)), r.id)
  for (const { id, kind, p } of payloads) {
    const payload = kind === 'routine' ? { routineId: typeof p.routineId === 'string' ? p.routineId : null, name: routine(p.name), steps: list(p.steps).map(step) } : step(p)
    db.run('UPDATE schedules SET payload = ? WHERE id = ?', JSON.stringify(payload), id)
  }

  const settings = parse(one<{ v: string }>(db, "SELECT v FROM meta WHERE k = 'settings'")?.v ?? 'null')
  if (settings?.shelf) {
    const groups = list(settings.shelf.groups)
    const group = converter(SHELF_GROUPS, 'group', groups.map((g) => g?.name))
    settings.shelf.groups = groups.map((g) => ({ ...g, name: group(g?.name) }))
    db.run("UPDATE meta SET v = ? WHERE k = 'settings'", JSON.stringify(settings))
  }

  // ── Notes and reasons ──
  for (const [table, column, none] of [['evaluations', 'note', ''], ['evaluations', 'reason', null], ['adjustments', 'note', ''], ['movements', 'note', '']] as const)
    for (const { v } of db.all<{ v: string }>(`SELECT DISTINCT ${column} AS v FROM ${table} WHERE ${column} IS NOT NULL AND ${column} <> ''`))
      db.run(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`, NOTES.id(v) ?? none, v)

  // ── Devices and notices ──
  for (const { label } of db.all<{ label: string }>('SELECT DISTINCT label FROM devices')) db.run('UPDATE devices SET label = ? WHERE label = ?', deviceKind(label), label)
  for (const n of db.all<{ id: string; params: string }>('SELECT id, params FROM notices')) {
    const out: Record<string, string | number> = {}
    for (const [k, v] of Object.entries(parse(n.params) ?? {})) {
      if (!/^[a-zA-Z]{1,20}$/.test(k)) continue
      if (k === 'label') out[k] = deviceKind(v)
      else if (typeof v === 'number' || (typeof v === 'string' && /^([\d:T-]{1,20}|returned)$/.test(v))) out[k] = v
    }
    db.run('UPDATE notices SET params = ? WHERE id = ?', JSON.stringify(out), n.id)
  }

  // A kept refusal may quote a note; asking again gives the same refusal.
  db.run(`DELETE FROM commands WHERE result LIKE '%"entryChanged"%'`)
}

/**
 * For routines kept before `starter` existed (schema 5): one with the name and the
 * tasks of an app routine is that one, even with other times or points. Each app
 * routine is there once: the one in use, or else the last set aside.
 */
export function markAppRoutines(db: Db): void {
  const seen = new Set<string>()
  for (const r of db.all<{ id: string; name: string; steps: string }>('SELECT id, name, steps FROM routines ORDER BY archived_at IS NOT NULL, archived_at DESC, created_at, id')) {
    const same = appRoutine(r.name)?.map((x) => x.name).join() === list(parse(r.steps)).map((x) => x?.name).join()
    if (same && !seen.has(r.name)) db.run('UPDATE routines SET starter = ? WHERE id = ?', r.name, r.id)
    if (same) seen.add(r.name)
  }
}
