// Every name and phrase a family can use. Nothing in the app is typed freely:
// the parent chooses from these lists, the server keeps only the entry's id and
// refuses anything else, and each device reads it in its own language. An id is
// never renamed or removed, because it is in the families' history.

import type { Lang } from './protocol'

type Names = [pt: string, en: string]

export class List {
  readonly ids: string[]
  private byName = new Map<string, string>()

  constructor(
    private names: Record<string, Names>,
    aliases: Record<string, string> = {},
  ) {
    this.ids = Object.keys(names)
    for (const [alias, id] of Object.entries(aliases)) this.byName.set(plain(alias), id)
    for (const id of this.ids) for (const n of names[id]) this.byName.set(plain(n), id)
    for (const id of this.ids) this.byName.set(id, id)
  }

  /** The id of an entry given by its id or by its name in either language; null when it is not on the list. */
  id(v: unknown): string | null {
    return typeof v === 'string' ? (this.byName.get(v) ?? this.byName.get(plain(v)) ?? null) : null
  }

  /** Everything an entry answers to, without accents: both names, its aliases and its id. */
  words(id: string): string {
    return [...this.byName].filter(([, x]) => x === id).map(([n]) => n).join(' ')
  }

  name(id: string, lang: Lang): string {
    return this.names[id]?.[lang === 'pt-PT' ? 0 : 1] ?? ''
  }
}

/** Case, accents, spaces and closing punctuation do not make another name. */
const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.!]+$/, '')

const numbered = (n: number, id: string, pt: string, en: string): Record<string, Names> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`${id}${i + 1}`, [`${pt} ${i + 1}`, `${en} ${i + 1}`]]))

// ── Tasks ───────────────────────────────────────────────────────────────────

/** Minutes and points are only a starting point: the parent changes them. */
type Item = [icon: string, minutes: number, points: number, pt: string, en: string]

const GROUPS: { names: Names; items: Record<string, Item> }[] = [
  {
    names: ['Higiene e corpo', 'Washing and dressing'],
    items: {
      teeth: ['🪥', 3, 1, 'Lavar os dentes', 'Brush teeth'],
      shower: ['🚿', 15, 2, 'Tomar banho', 'Take a shower'],
      face: ['🧼', 3, 1, 'Lavar a cara', 'Wash your face'],
      hands: ['🫧', 2, 1, 'Lavar as mãos', 'Wash your hands'],
      hair: ['💇', 5, 1, 'Pentear o cabelo', 'Brush your hair'],
      hairwash: ['🧴', 15, 2, 'Lavar o cabelo', 'Wash your hair'],
      nails: ['💅', 10, 1, 'Cortar as unhas', 'Cut your nails'],
      dress: ['👕', 5, 2, 'Vestir', 'Get dressed'],
      pyjamas: ['🛏️', 5, 1, 'Vestir o pijama', 'Put on pyjamas'],
      shoes: ['👟', 3, 1, 'Calçar os sapatos', 'Put on your shoes'],
      coat: ['🧥', 3, 1, 'Vestir o casaco', 'Put on your coat'],
      wakeup: ['⏰', 5, 2, 'Levantar da cama', 'Get out of bed'],
    },
  },
  {
    names: ['Refeições', 'Meals'],
    items: {
      breakfast: ['🥣', 10, 2, 'Pequeno-almoço', 'Breakfast'],
      lunch: ['🍝', 30, 2, 'Almoçar', 'Lunch'],
      snack: ['🍎', 15, 1, 'Lanchar', 'Snack'],
      dinner: ['🍲', 30, 2, 'Jantar', 'Dinner'],
      fruit: ['🍐', 10, 1, 'Comer a fruta', 'Eat your fruit'],
      water: ['💧', 2, 1, 'Beber água', 'Drink water'],
      table: ['🍽️', 5, 1, 'Pôr a mesa', 'Set the table'],
      cleartable: ['🧽', 5, 1, 'Levantar a mesa', 'Clear the table'],
      lunchbox: ['🥪', 10, 2, 'Preparar o lanche', 'Pack your snack'],
      cook: ['🧑‍🍳', 30, 3, 'Ajudar a cozinhar', 'Help with the cooking'],
    },
  },
  {
    names: ['Escola e estudo', 'School and study'],
    items: {
      homework: ['📚', 30, 3, 'Trabalhos de casa', 'Homework'],
      bag: ['🎒', 5, 1, 'Preparar a mochila', 'Pack the school bag'],
      read: ['📖', 15, 2, 'Ler um livro', 'Read a book'],
      readaloud: ['🗣️', 10, 2, 'Ler em voz alta', 'Read out loud'],
      study: ['📝', 30, 3, 'Estudar', 'Study'],
      testprep: ['🧠', 45, 4, 'Estudar para um teste', 'Study for a test'],
      maths: ['➗', 20, 3, 'Praticar matemática', 'Maths practice'],
      times: ['✖️', 10, 2, 'Praticar a tabuada', 'Times tables'],
      writing: ['✏️', 15, 2, 'Praticar a escrita', 'Writing practice'],
      spelling: ['🔤', 10, 2, 'Fazer um ditado', 'Spelling practice'],
      language: ['🌍', 15, 2, 'Praticar uma língua', 'Language practice'],
      project: ['🔬', 45, 4, 'Trabalho de projeto', 'School project'],
      tomorrow: ['🗓️', 10, 1, 'Ver o que há amanhã', 'Check what is on tomorrow'],
      uniform: ['👚', 5, 1, 'Escolher a roupa de amanhã', 'Choose tomorrow’s clothes'],
    },
  },
  {
    names: ['Quarto e brinquedos', 'Bedroom and toys'],
    items: {
      room: ['🧸', 15, 2, 'Arrumar o quarto', 'Tidy the bedroom'],
      bed: ['🛌', 5, 1, 'Fazer a cama', 'Make the bed'],
      toys: ['🧩', 10, 1, 'Arrumar os brinquedos', 'Put the toys away'],
      desk: ['🗂️', 10, 2, 'Arrumar a secretária', 'Tidy the desk'],
      books: ['📕', 5, 1, 'Arrumar os livros', 'Put the books away'],
      wardrobe: ['👗', 20, 2, 'Arrumar o roupeiro', 'Tidy the wardrobe'],
      airroom: ['🪟', 5, 1, 'Arejar o quarto', 'Air the bedroom'],
    },
  },
  {
    names: ['Ajudar em casa', 'Helping at home'],
    items: {
      dishes: ['🍴', 15, 2, 'Lavar a loiça', 'Wash the dishes'],
      dishwasher: ['🫙', 10, 2, 'Arrumar a máquina da loiça', 'Empty the dishwasher'],
      laundry: ['🧺', 5, 1, 'Pôr a roupa para lavar', 'Put clothes in the laundry'],
      folding: ['🧦', 15, 2, 'Dobrar a roupa', 'Fold the clothes'],
      hanging: ['👖', 10, 2, 'Estender a roupa', 'Hang out the washing'],
      sweep: ['🧹', 10, 2, 'Varrer o chão', 'Sweep the floor'],
      vacuum: ['🌀', 15, 2, 'Aspirar', 'Vacuum'],
      dust: ['🪶', 10, 2, 'Limpar o pó', 'Dust'],
      bathroom: ['🛁', 10, 2, 'Arrumar a casa de banho', 'Tidy the bathroom'],
      livingroom: ['🛋️', 10, 2, 'Arrumar a sala', 'Tidy the living room'],
      trash: ['🗑️', 5, 1, 'Levar o lixo', 'Take out the rubbish'],
      recycling: ['♻️', 5, 1, 'Separar a reciclagem', 'Sort the recycling'],
      groceries: ['🛒', 10, 1, 'Arrumar as compras', 'Put the shopping away'],
      plants: ['🪴', 5, 1, 'Regar as plantas', 'Water the plants'],
      feedpet: ['🥫', 5, 1, 'Dar comida ao animal', 'Feed the pet'],
      walkdog: ['🐕', 20, 2, 'Passear o cão', 'Walk the dog'],
      litter: ['🐾', 10, 2, 'Limpar o espaço do animal', 'Clean the pet’s place'],
      garden: ['🌱', 20, 2, 'Ajudar no jardim', 'Help in the garden'],
    },
  },
  {
    names: ['Desporto, música e descanso', 'Sport, music and rest'],
    items: {
      training: ['⚽', 60, 3, 'Treinar', 'Sports practice'],
      sportsbag: ['🥅', 10, 1, 'Preparar o saco do desporto', 'Pack the sports bag'],
      exercise: ['🤸', 15, 2, 'Fazer exercício', 'Exercise'],
      bike: ['🚲', 30, 2, 'Andar de bicicleta', 'Ride a bike'],
      outside: ['🌳', 30, 2, 'Brincar ao ar livre', 'Play outside'],
      swim: ['🏊', 45, 3, 'Natação', 'Swimming'],
      dance: ['💃', 30, 2, 'Dançar', 'Dance'],
      music: ['🎵', 20, 3, 'Praticar um instrumento', 'Practise an instrument'],
      draw: ['🎨', 20, 2, 'Desenhar ou pintar', 'Draw or paint'],
      calm: ['🧘', 5, 1, 'Um momento de calma', 'A calm moment'],
      screensoff: ['📵', 5, 2, 'Desligar os ecrãs', 'Turn the screens off'],
      bedtime: ['🌙', 10, 2, 'Ir para a cama', 'Go to bed'],
    },
  },
  {
    names: ['Missões', 'Missions'],
    // For everything that is not above: the family agrees what each number means.
    items: Object.fromEntries(Array.from({ length: 30 }, (_, i): [string, Item] => [`mission${i + 1}`, ['⭐', 10, 1, `Missão ${i + 1}`, `Mission ${i + 1}`]])),
  },
]

const ITEMS: Record<string, Item> = Object.assign({}, ...GROUPS.map((g) => g.items))

/** Names families are likely to have typed before the list existed. */
export const TASKS = new List(Object.fromEntries(Object.entries(ITEMS).map(([id, x]): [string, Names] => [id, [x[3], x[4]]])), {
  dentes: 'teeth',
  'escovar os dentes': 'teeth',
  'lavar dentes': 'teeth',
  banho: 'shower',
  'tomar duche': 'shower',
  duche: 'shower',
  'vestir-se': 'dress',
  'vestir-te': 'dress',
  'vestir a roupa': 'dress',
  pijama: 'pyjamas',
  'por o pijama': 'pyjamas',
  'tomar o pequeno-almoco': 'breakfast',
  'tomar pequeno-almoco': 'breakfast',
  'comer o pequeno-almoco': 'breakfast',
  almoco: 'lunch',
  lanche: 'snack',
  'por a mesa': 'table',
  tpc: 'homework',
  tpcs: 'homework',
  'fazer os tpc': 'homework',
  'fazer os trabalhos de casa': 'homework',
  mochila: 'bag',
  'arrumar a mochila': 'bag',
  'preparar a mochila da escola': 'bag',
  'preparar a mochila para a escola': 'bag',
  ler: 'read',
  leitura: 'read',
  tabuada: 'times',
  'estudar matematica': 'maths',
  'arrumar quarto': 'room',
  'arrumar brinquedos': 'toys',
  'aspirar o quarto': 'vacuum',
  'por o lixo': 'trash',
  dormir: 'bedtime',
  'ir dormir': 'bedtime',
  'lavar loica': 'dishes',
})

export const TASK_GROUPS = GROUPS.map((g) => ({ name: (lang: Lang) => g.names[lang === 'pt-PT' ? 0 : 1], ids: Object.keys(g.items) }))

/** Other words a parent may look for. Only for the search: they are never a task's name. */
const ALSO: Record<string, string> = {
  screensoff: 'ecra tv televisao telemovel tablet consola computador jogos internet noite relaxar deitar phone television computer games night relax',
  calm: 'relaxar respirar descansar acalmar meditar noite relax breathe rest night',
  bedtime: 'deitar sono descansar noite sleep night',
  pyjamas: 'deitar noite sleep night',
  read: 'historia leitura noite story night',
  shower: 'higiene banheira duche bath wash',
  hands: 'higiene sabonete soap',
  face: 'higiene rosto',
  wakeup: 'acordar manha despertar morning',
  breakfast: 'comer manha cereais eat morning',
  lunch: 'comer eat',
  dinner: 'comer eat',
  snack: 'comer eat',
  dishes: 'louca pratos cozinha plates kitchen',
  dishwasher: 'louca pratos cozinha plates kitchen',
  cook: 'cozinha kitchen',
  laundry: 'maquina sujo dirty',
  trash: 'contentor garbage bin trash',
  recycling: 'lixo ecoponto garbage bin trash',
  feedpet: 'gato cao racao cat dog food',
  walkdog: 'animal rua pet walk',
  litter: 'gato cao areia caixa gaiola cat dog litter box cage',
  training: 'futebol ginastica judo basquetebol football soccer gym',
  sportsbag: 'futebol treino mochila football soccer gym',
  music: 'piano guitarra flauta violino guitar flute violin',
  project: 'grupo group',
  language: 'ingles frances espanhol english french spanish',
  outside: 'parque rua jardim park garden',
  toys: 'jogos legos games',
}
const HAYSTACK: [id: string, words: string[]][] = GROUPS.flatMap((g) => Object.keys(g.items).map((id): [string, string[]] => [id, plain(`${TASKS.words(id)} ${ALSO[id] ?? ''} ${g.names.join(' ')}`).split(/[\s-]+/)]))

/** Tasks for what the parent types, best first. Every word must begin a word of the task, its category or something like it. */
export function searchTasks(query: string, lang: Lang): string[] {
  const words = plain(query).split(/[\s-]+/).filter(Boolean)
  if (!words.length) return []
  const all = (hay: string[]) => words.every((w) => hay.some((h) => h.startsWith(w)))
  const found = HAYSTACK.filter(([, hay]) => all(hay)).map(([id]) => id)
  const inName = (id: string) => all(plain(TASKS.name(id, lang)).split(/[\s-]+/))
  return [...found.filter(inName), ...found.filter((id) => !inName(id))]
}

export const taskIcon = (id: string): string => ITEMS[id]?.[0] ?? '⭐'
/** What the form suggests for a task just chosen. */
export const taskDefaults = (id: string): { minutes: number; points: number } => ({ minutes: ITEMS[id]?.[1] ?? 10, points: ITEMS[id]?.[2] ?? 1 })

// ── Routines and groups ─────────────────────────────────────────────────────

const MOMENTS: Record<string, Names> = {
  morning: ['Manhã', 'Morning'],
  beforeschool: ['Antes da escola', 'Before school'],
  afterschool: ['Depois da escola', 'After school'],
  afternoon: ['Tarde', 'Afternoon'],
  evening: ['Fim do dia', 'Evening'],
  bedtime: ['Hora de dormir', 'Bedtime'],
  meals: ['Refeições', 'Meals'],
  study: ['Estudo', 'Study'],
  tidying: ['Arrumações', 'Tidying up'],
  sport: ['Desporto', 'Sport'],
  music: ['Música', 'Music'],
  pets: ['Animais', 'Pets'],
  weekend: ['Fim de semana', 'Weekend'],
  holidays: ['Férias', 'Holidays'],
}

export const ROUTINES = new List({ ...MOMENTS, ...numbered(10, 'routine', 'Rotina', 'Routine') }, { 'manha de escola': 'beforeschool', noite: 'evening', deitar: 'bedtime' })

export const SHELF_GROUPS = new List(
  {
    ...MOMENTS,
    everyday: ['Todos os dias', 'Every day'],
    sometimes: ['De vez em quando', 'Now and then'],
    hygiene: ['Higiene', 'Washing'],
    school: ['Escola', 'School'],
    home: ['Casa', 'Home'],
    ...numbered(10, 'group', 'Grupo', 'Group'),
  },
  { noite: 'evening', 'dia-a-dia': 'everyday' },
)

// ── Notes and reasons ───────────────────────────────────────────────────────

const PHRASES: { names: Names; items: Record<string, Names> }[] = [
  {
    names: ['Correu bem', 'It went well'],
    items: {
      good: ['Boa!', 'Nice one!'],
      excellent: ['Excelente trabalho!', 'Excellent work!'],
      welldone: ['Ficou muito bem feito.', 'It is very well done.'],
      alone: ['Fizeste tudo sem ajuda.', 'You did it all without help.'],
      rightaway: ['Começaste logo!', 'You started right away!'],
      quick: ['Que rapidez!', 'That was quick!'],
      effort: ['Vi o teu esforço.', 'I saw your effort.'],
      keptgoing: ['Não desististe!', 'You did not give up!'],
      helped: ['A tua ajuda fez diferença.', 'Your help made a difference.'],
      kind: ['Que gesto tão simpático.', 'That was very kind.'],
      better: ['Cada vez melhor!', 'Better every time!'],
    },
  },
  {
    names: ['Para a próxima', 'For next time'],
    items: {
      tidyleft: ['Ainda falta arrumar.', 'There is still some tidying to do.'],
      partleft: ['Falta acabar uma parte.', 'One part is still missing.'],
      calmer: ['Para a próxima, com mais calma.', 'Next time, take it slower.'],
      sooner: ['Para a próxima, começa mais cedo.', 'Next time, start sooner.'],
      together: ['Para a próxima fazemos juntos.', 'Next time we will do it together.'],
      talk: ['Depois falamos sobre isto.', 'We will talk about it later.'],
      tryagain: ['Amanhã tentas outra vez.', 'You can try again tomorrow.'],
    },
  },
  {
    names: ['Porquê', 'Why'],
    items: {
      extrahelp: ['Ajuda extra em casa.', 'Extra help at home.'],
      bonus: ['Bónus da semana.', 'Bonus of the week.'],
      agreed: ['Como combinámos.', 'As we agreed.'],
      reward: ['Pontos usados num prémio.', 'Points spent on a reward.'],
      settle: ['Acerto de pontos.', 'Points set right.'],
      checked: ['Voltei a verificar.', 'I checked again.'],
      mistake: ['Foi engano meu.', 'That was my mistake.'],
      wrongtime: ['O tempo não estava certo.', 'The time was not right.'],
    },
  },
]

export const NOTES = new List(Object.assign({}, ...PHRASES.map((g) => g.items)))
export const NOTE_GROUPS = PHRASES.map((g) => ({ name: (lang: Lang) => g.names[lang === 'pt-PT' ? 0 : 1], ids: Object.keys(g.items) }))
