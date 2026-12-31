// Tasks and routines a new family starts with, all from the catalogue. They are
// ordinary saved entries from then on: changed, removed or used like any other.

import { ROUTINES, TASKS, taskDefaults } from './catalogue'
import type { StepParams } from './protocol'

const TASK_IDS = ['teeth', 'shower', 'homework', 'read', 'room', 'table']
const ROUTINE_STEPS: [name: string, steps: string[]][] = [
  ['morning', ['breakfast', 'teeth', 'dress', 'bag']],
  ['afterschool', ['snack', 'homework', 'bag']],
  ['bedtime', ['shower', 'pyjamas', 'teeth', 'read']],
]

/** The ready-made entries the library does not have yet. Names may be ids or in either language. */
export function missingStarters(library: { templates: { name: string }[]; routines: { name: string }[] }): { tasks: StepParams[]; routines: { name: string; steps: StepParams[] }[] } {
  const step = (id: string): StepParams => ({ name: id, durationMs: taskDefaults(id).minutes * 60_000, value: taskDefaults(id).points })
  const tasks = new Set(library.templates.map((x) => TASKS.id(x.name)))
  const routines = new Set(library.routines.map((x) => ROUTINES.id(x.name)))
  return {
    tasks: TASK_IDS.filter((id) => !tasks.has(id)).map(step),
    routines: ROUTINE_STEPS.filter(([id]) => !routines.has(id)).map(([name, steps]) => ({ name, steps: steps.map(step) })),
  }
}
