// Tasks and routines a new family starts with, in the parent's language. They
// are ordinary saved entries from then on: edited, removed or used like any other.

import type { Lang, StepParams } from './protocol'

type Names = Record<Lang, string>
type Item = [icon: string, minutes: number, value: number, name: Names]

const TEETH: Item = ['🪥', 3, 1, { 'pt-PT': 'Lavar os dentes', 'en-US': 'Brush teeth' }]
const BATH: Item = ['🚿', 15, 2, { 'pt-PT': 'Tomar banho', 'en-US': 'Take a shower' }]
const HOMEWORK: Item = ['📚', 30, 3, { 'pt-PT': 'Trabalhos de casa', 'en-US': 'Homework' }]
const BAG: Item = ['🎒', 5, 1, { 'pt-PT': 'Preparar a mochila', 'en-US': 'Pack the school bag' }]
const READ: Item = ['📖', 15, 2, { 'pt-PT': 'Ler um livro', 'en-US': 'Read a book' }]

const TASKS: Item[] = [
  TEETH,
  BATH,
  HOMEWORK,
  READ,
  ['🧸', 15, 2, { 'pt-PT': 'Arrumar o quarto', 'en-US': 'Tidy the bedroom' }],
  ['🍽️', 5, 1, { 'pt-PT': 'Pôr a mesa', 'en-US': 'Set the table' }],
]

const ROUTINES: [Names, Item[]][] = [
  [
    { 'pt-PT': 'Manhã', 'en-US': 'Morning' },
    [['🥣', 10, 2, { 'pt-PT': 'Pequeno-almoço', 'en-US': 'Breakfast' }], TEETH, ['👕', 5, 2, { 'pt-PT': 'Vestir', 'en-US': 'Get dressed' }], BAG],
  ],
  [{ 'pt-PT': 'Depois da escola', 'en-US': 'After school' }, [['🍎', 15, 1, { 'pt-PT': 'Lanchar', 'en-US': 'Snack' }], HOMEWORK, BAG]],
  [{ 'pt-PT': 'Hora de dormir', 'en-US': 'Bedtime' }, [BATH, ['🛏️', 5, 1, { 'pt-PT': 'Vestir o pijama', 'en-US': 'Put on pyjamas' }], TEETH, READ]],
]

const OTHER_NAME: Record<Lang, Map<string, string>> = { 'pt-PT': new Map(), 'en-US': new Map() }
for (const n of [...TASKS.map((x) => x[3]), ...ROUTINES.flatMap(([name, steps]) => [name, ...steps.map((x) => x[3])])]) {
  OTHER_NAME['pt-PT'].set(n['en-US'], n['pt-PT'])
  OTHER_NAME['en-US'].set(n['pt-PT'], n['en-US'])
}

/** A ready-made name in `lang`. A name the parent wrote or changed stays as it is. */
export const starterName = (name: string, lang: Lang): string => OTHER_NAME[lang].get(name) ?? name

/** Whether the library has it under its name in either language, so a change of language offers nothing twice. */
const has = (library: { name: string }[], names: Names) =>
  library.some((x) => Object.values(names).some((n) => n.toLowerCase() === x.name.trim().toLowerCase()))

/** The ready-made entries the library does not have yet, compared by name. */
export function missingStarters(lang: Lang, library: { templates: { name: string }[]; routines: { name: string }[] }): { tasks: StepParams[]; routines: { name: string; steps: StepParams[] }[] } {
  const step = ([icon, minutes, value, name]: Item): StepParams => ({ name: name[lang], icon, durationMs: minutes * 60_000, value })
  return {
    tasks: TASKS.filter((x) => !has(library.templates, x[3])).map(step),
    routines: ROUTINES.filter(([name]) => !has(library.routines, name)).map(([name, steps]) => ({ name: name[lang], steps: steps.map(step) })),
  }
}
