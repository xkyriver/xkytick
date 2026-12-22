// How the characters look after a result. Never sad: a rejected task is calm.
import type { ResultView } from './protocol'

/** A result just given comes first; later it is one line among the others. */
export const isFresh = (last: ResultView | null | undefined, now: number): last is ResultView => !!last && now - last.evaluatedAt < 10 * 60_000

export const moodAfter = (last: ResultView | null | undefined, now: number): 'hello' | 'happy' | 'calm' =>
  !isFresh(last, now) ? 'hello' : last.decision === 'approve' ? 'happy' : 'calm'
