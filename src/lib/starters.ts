// The app's own routines, and what a new family starts with. All from the
// catalogue. Once in use they are ordinary entries the parent may change; an
// app routine remembers which one it is, so it can go back to the original.

import { taskDefaults } from './catalogue'
import type { StepParams } from './protocol'

/** Tasks a new family starts with. */
export const FIRST_TASKS = ['teeth', 'shower', 'homework', 'read', 'room', 'table']
export const FIRST_ROUTINES = ['morning', 'afterschool', 'bedtime']

/** By id, which is also the routine's name in the catalogue. An id is never renamed or removed. */
const STEPS: Record<string, string[]> = {
  morning: ['breakfast', 'teeth', 'dress', 'bag'],
  beforeschool: ['lunchbox', 'shoes', 'coat'],
  afterschool: ['snack', 'homework', 'bag'],
  bedtime: ['shower', 'pyjamas', 'teeth', 'read'],
  meals: ['hands', 'table', 'dinner', 'cleartable'],
  study: ['homework', 'times', 'readaloud', 'tomorrow'],
  tidying: ['bed', 'toys', 'desk', 'airroom'],
  sport: ['sportsbag', 'training', 'shower'],
  music: ['music', 'dance'],
  pets: ['feedpet', 'walkdog', 'litter'],
  weekend: ['room', 'vacuum', 'outside', 'read'],
  holidays: ['outside', 'read', 'draw'],
}
export const APP_ROUTINES = Object.keys(STEPS)

export const stepOf = (id: string): StepParams => ({ name: id, durationMs: taskDefaults(id).minutes * 60_000, value: taskDefaults(id).points })

/** The original steps of an app routine; null when there is no such routine. */
export const appRoutine = (id: unknown): StepParams[] | null => (typeof id === 'string' && Object.hasOwn(STEPS, id) ? STEPS[id].map(stepOf) : null)

/** Whether a routine (with ids) is no longer as the app made it. */
export function isChanged(starter: string, name: string, steps: StepParams[]): boolean {
  const key = (all: StepParams[] | null) => JSON.stringify(all?.map((x) => [x.name, x.durationMs, x.value]))
  return name !== starter || key(steps) !== key(appRoutine(starter))
}
