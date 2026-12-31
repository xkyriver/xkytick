// The eight Guardians of the Hours: each child goes by one of them, so no name
// of a child is ever written. Original characters. Two children of a family
// never share one. The drawings are in src/ui/shared/guardians/<id>.svg.

import type { Lang } from './protocol'

interface Text {
  title: string
  /** What this guardian is good at. */
  gift: string
  story: string
  /** Said to the child after an approved task. */
  cheer: string
}
export interface Guardian {
  name: string
  /** A sign for places where the drawing does not fit. */
  sign: string
  sky: [string, string]
  text: Record<Lang, Text>
}

export const GUARDIANS = {
  zaruk: {
    name: 'Zaruk',
    sign: '⚡',
    sky: ['#e2e4ff', '#a9b4f2'],
    text: {
      'pt-PT': { title: 'O Relâmpago', gift: 'Começar logo', story: 'Zaruk nasceu numa ilha onde nunca parava de trovejar. Um dia chegou tão tarde à corrida que decidiu nunca mais dizer «já vou». Hoje guarda a Hora do Primeiro Passo.', cheer: 'Que relâmpago!' },
      'en-US': { title: 'The Lightning Bolt', gift: 'Starting right away', story: 'Zaruk was born on an island where the thunder never stopped. One day he was so late for the race that he decided never to say “in a minute” again. Today he guards the Hour of the First Step.', cheer: 'Fast as lightning!' },
    },
  },
  mirelva: {
    name: 'Mirelva',
    sign: '🌿',
    sky: ['#d9f5c8', '#9bd982'],
    text: {
      'pt-PT': { title: 'A Guardiã do Bosque', gift: 'Ter paciência', story: 'Mirelva plantou uma semente e esperou cem dias. Quando a árvore cresceu, deu-lhe um ramo que brilha. Guarda a Hora de Crescer e sabe que tudo tem o seu tempo.', cheer: 'Mais uma folha na árvore!' },
      'en-US': { title: 'The Forest Keeper', gift: 'Being patient', story: 'Mirelva planted a seed and waited a hundred days. When the tree grew, it gave her a branch that glows. She guards the Hour of Growing and knows that everything takes its time.', cheer: 'One more leaf on the tree!' },
    },
  },
  nevira: {
    name: 'Nevira',
    sign: '🏹',
    sky: ['#dcefff', '#9fc4f5'],
    text: {
      'pt-PT': { title: 'A Arqueira do Gelo', gift: 'Ficar com atenção', story: 'No Monte Branco, o vento distrai toda a gente, menos Nevira. Respira fundo, olha para o alvo e só depois dispara. Guarda a Hora da Atenção.', cheer: 'Mesmo no alvo!' },
      'en-US': { title: 'The Ice Archer', gift: 'Paying attention', story: 'On the White Mountain the wind distracts everyone except Nevira. She takes a deep breath, looks at the target and only then lets go. She guards the Hour of Attention.', cheer: 'Right on target!' },
    },
  },
  brumor: {
    name: 'Brumor',
    sign: '🪨',
    sky: ['#f3e4cf', '#d9bd94'],
    text: {
      'pt-PT': { title: 'O Gigante de Pedra', gift: 'Não desistir', story: 'Brumor dormiu mil anos, e um rebento nasceu-lhe na cabeça. Anda devagar para não o deixar cair, mas chega sempre ao fim. Guarda a Hora da Força.', cheer: 'Chegaste ao fim!' },
      'en-US': { title: 'The Stone Giant', gift: 'Not giving up', story: 'Brumor slept for a thousand years, and a sprout grew on his head. He walks slowly so that it does not fall, but he always gets there. He guards the Hour of Strength.', cheer: 'You made it to the end!' },
    },
  },
  onduri: {
    name: 'Onduri',
    sign: '🌊',
    sky: ['#d5faf5', '#8ae0d8'],
    text: {
      'pt-PT': { title: 'O Príncipe das Marés', gift: 'Cuidar de si', story: 'Onduri vive num palácio de bolhas e conhece todas as correntes. Quando o mar ficou turvo, limpou-o onda a onda. Guarda a Hora da Água.', cheer: 'Que grande onda!' },
      'en-US': { title: 'The Prince of Tides', gift: 'Taking care of yourself', story: 'Onduri lives in a palace of bubbles and knows every current. When the sea turned cloudy, he cleaned it wave by wave. He guards the Hour of Water.', cheer: 'What a great wave!' },
    },
  },
  rebito: {
    name: 'Rebito',
    sign: '🤖',
    sky: ['#ffe3cf', '#ffb98a'],
    text: {
      'pt-PT': { title: 'O Robô Inventor', gift: 'Arrumar e criar', story: 'Alguém deixou Rebito numa caixa de peças perdidas. Arrumou-as uma a uma e, com as que sobraram, construiu os próprios braços. Guarda a Hora das Ideias.', cheer: 'Bip bip! Trabalho perfeito!' },
      'en-US': { title: 'The Robot Inventor', gift: 'Tidying and creating', story: 'Someone left Rebito in a box of lost parts. He put them in order one by one and, with the ones left over, built his own arms. He guards the Hour of Ideas.', cheer: 'Beep beep! Perfect work!' },
    },
  },
  azulume: {
    name: 'Azulume',
    sign: '🐉',
    sky: ['#dde2ff', '#a3b0fa'],
    text: {
      'pt-PT': { title: 'O Dragão da Chama Azul', gift: 'Ter coragem', story: 'Os outros dragões riam-se da chama azul, até à noite em que só ela iluminou o caminho. Azulume treme às vezes, mas avança. Guarda a Hora da Coragem.', cheer: 'A chama ficou maior!' },
      'en-US': { title: 'The Blue Flame Dragon', gift: 'Being brave', story: 'The other dragons laughed at the blue flame, until the night when it was the only one to light the way. Azulume trembles sometimes, but keeps going. He guards the Hour of Courage.', cheer: 'The flame grew bigger!' },
    },
  },
  oruna: {
    name: 'Oruna',
    sign: '🦉',
    sky: ['#e9deff', '#b9a0ec'],
    text: {
      'pt-PT': { title: 'A Coruja da Lua', gift: 'Descansar bem', story: 'Oruna leva uma lanterna com um pedaço de luar e uma história para cada noite. Quando fecha as asas, a ilha adormece. Guarda a Hora do Sono.', cheer: 'A lua sorriu para ti!' },
      'en-US': { title: 'The Moon Owl', gift: 'Resting well', story: 'Oruna carries a lantern with a piece of moonlight and a story for every night. When she folds her wings, the island falls asleep. She guards the Hour of Sleep.', cheer: 'The moon smiled at you!' },
    },
  },
} satisfies Record<string, Guardian>

export type GuardianId = keyof typeof GUARDIANS
export const GUARDIAN_IDS = Object.keys(GUARDIANS) as GuardianId[]
export const isGuardian = (v: unknown): v is GuardianId => typeof v === 'string' && Object.hasOwn(GUARDIANS, v)

export const LEGEND: Record<Lang, string> = {
  'pt-PT': 'Nas Ilhas do Tempo havia um Grande Relógio. Uma noite parou, e as suas oito luzes espalharam-se. Cada guardião encontrou uma, e cada tarefa feita ajuda o relógio a voltar a brilhar.',
  'en-US': 'On the Islands of Time there was a Great Clock. One night it stopped, and its eight lights scattered. Each guardian found one, and every finished task helps the clock shine again.',
}
