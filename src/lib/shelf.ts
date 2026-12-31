// How the parent keeps saved tasks and routines on the Today screen: loose ones
// first, always in sight, then groups that open and close. The shelf only names
// entries; whatever it does not name (something new) goes to the end of the
// loose ones, and names of removed entries are ignored.
import type { RoutineView, Shelf, TemplateView } from './protocol'

export type Entry = { ref: string; kind: 'task'; task: TemplateView } | { ref: string; kind: 'routine'; routine: RoutineView }
export interface Group {
  id: string
  name: string
  entries: Entry[]
}

export const EMPTY_SHELF: Shelf = { rev: 0, loose: [], groups: [] }

/** `shelf` may be missing for a moment while an update reaches the server. */
export function arrange(shelf: Shelf | undefined, library: { templates: TemplateView[]; routines: RoutineView[] }): { loose: Entry[]; groups: Group[] } {
  const { loose: first, groups: named } = shelf ?? EMPTY_SHELF
  const left = new Map<string, Entry>()
  for (const routine of library.routines) left.set(`routine:${routine.id}`, { ref: `routine:${routine.id}`, kind: 'routine', routine })
  for (const task of library.templates) left.set(`task:${task.id}`, { ref: `task:${task.id}`, kind: 'task', task })
  const take = (refs: string[]) =>
    refs.flatMap((ref) => {
      const e = left.get(ref)
      left.delete(ref)
      return e ? [e] : []
    })
  const loose = take(first)
  const groups = named.map((g) => ({ id: g.id, name: g.name, entries: take(g.items) }))
  return { loose: [...loose, ...left.values()], groups }
}

// While organizing, everything is one list: an entry belongs to the group whose
// heading comes before it, so moving a row is all there is to do.
export type Row = { key: string; kind: 'entry'; entry: Entry } | { key: string; kind: 'group'; name: string }

export function toRows({ loose, groups }: ReturnType<typeof arrange>): Row[] {
  const entry = (e: Entry): Row => ({ key: e.ref, kind: 'entry', entry: e })
  return [...loose.map(entry), ...groups.flatMap((g): Row[] => [{ key: g.id, kind: 'group', name: g.name }, ...g.entries.map(entry)])]
}

export function fromRows(rows: Row[]): Pick<Shelf, 'loose' | 'groups'> {
  const out: Pick<Shelf, 'loose' | 'groups'> = { loose: [], groups: [] }
  for (const r of rows) {
    if (r.kind === 'group') out.groups.push({ id: r.key, name: r.name, items: [] })
    else (out.groups.at(-1)?.items ?? out.loose).push(r.key)
  }
  return out
}

/** Rows of the block at `i`: a group moves with its entries, an entry alone. */
export function blockSize(rows: Row[], i: number): number {
  if (rows[i].kind === 'entry') return 1
  const next = rows.findIndex((r, j) => j > i && r.kind === 'group')
  return (next < 0 ? rows.length : next) - i
}

/** Moves the block at `from` so that it starts before what is now at `to` (`rows.length` = the end). */
export function moveRow(rows: Row[], from: number, to: number): Row[] {
  const size = blockSize(rows, from)
  if (to >= from && to <= from + size) return rows
  const block = rows.slice(from, from + size)
  const rest = [...rows.slice(0, from), ...rows.slice(from + size)]
  rest.splice(to > from ? to - size : to, 0, ...block)
  return rest
}

/** Where a block may go: a group only between groups, never inside another one. */
export function places(rows: Row[], from: number): number[] {
  const all = [...rows.keys(), rows.length]
  return rows[from].kind === 'entry' ? all : all.filter((i) => i === rows.length || rows[i].kind === 'group')
}

/** One step up or down; null at the edge. An entry crosses into the next group. */
export function step(rows: Row[], from: number, by: -1 | 1): Row[] | null {
  const size = blockSize(rows, from)
  if (rows[from].kind === 'entry') {
    const to = by < 0 ? from - 1 : from + 2
    return to < 0 || to > rows.length ? null : moveRow(rows, from, to)
  }
  const spots = places(rows, from)
  const to = by < 0 ? spots.filter((i) => i < from).at(-1) : spots.filter((i) => i > from + size)[0]
  return to === undefined ? null : moveRow(rows, from, to)
}

/** Puts an entry at the end of a group, or of the loose ones. */
export function intoGroup(rows: Row[], from: number, group: string | null): Row[] {
  const head = group === null ? -1 : rows.findIndex((r) => r.key === group)
  const next = rows.findIndex((r, j) => j > head && r.kind === 'group')
  return moveRow(rows, from, next < 0 ? rows.length : next)
}

export const groupOf = (rows: Row[], i: number): string | null => rows.slice(0, i).findLast((r) => r.kind === 'group')?.key ?? null

/** Removes a group's heading. Its entries become loose; nothing is deleted. */
export function dissolve(rows: Row[], i: number): Row[] {
  const freed = rows.slice(i + 1, i + blockSize(rows, i))
  const rest = [...rows.slice(0, i), ...rows.slice(i + 1 + freed.length)]
  const first = rest.findIndex((r) => r.kind === 'group')
  rest.splice(first < 0 ? rest.length : first, 0, ...freed)
  return rest
}
