// What a wait says while it lasts. The first is the plain one and all a short
// wait ever shows; the others only keep the app from looking frozen. Children
// read them too: they blame nobody, promise no points and say nothing about
// the data. Each language has its own words, not a literal translation.
import { t } from './i18n/index.svelte'

export const waitingWords = (): string[] => [
  t('Loading…'),
  t('Tying the rocket’s shoelaces…'),
  t('Waking up the guardians…'),
  t('Winding up the stopwatch…'),
  t('Hunting for the other sock…'),
  t('Asking the toothbrush for directions…'),
  t('Teaching the pillow to fly…'),
  t('Combing the comet’s tail…'),
  t('Telling the pajamas a joke…'),
  t('Whispering a secret to the backpack…'),
  t('Stretching before the mission…'),
  t('Counting friendly dragons…'),
  t('Warming up for a high five…'),
  t('Blowing on the soup…'),
]

/** Any position but the one showing. */
export function another(index: number, count: number, random = Math.random): number {
  const pick = Math.floor(random() * (count - 1))
  return pick >= index ? pick + 1 : pick
}
