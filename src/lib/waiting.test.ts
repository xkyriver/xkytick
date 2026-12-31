import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from './i18n/index.svelte'
import { another, waitingWords } from './waiting'

const before = i18n.lang
afterEach(() => void (i18n.lang = before))

describe('what a wait says', () => {
  it('starts with the plain words and has 12 to 16, all different, in each language', () => {
    for (const [lang, first] of [['pt-PT', 'A carregar…'], ['en-US', 'Loading…']] as const) {
      i18n.lang = lang
      const words = waitingWords()
      expect(words[0]).toBe(first)
      expect(words.length).toBeGreaterThanOrEqual(12)
      expect(words.length).toBeLessThanOrEqual(16)
      expect(new Set(words).size).toBe(words.length)
      // Nothing that could be taken for a fact about points or data.
      expect(words.filter((w) => /point|star|save|ready|done|ponto|estrela|guardad|pront|quase/i.test(w))).toEqual([])
    }
  })
  it('never says the same twice in a row, and can reach every one', () => {
    for (let i = 0; i < 5; i++) {
      const reached = [0, 0.25, 0.5, 0.75, 0.999].map((r) => another(i, 5, () => r))
      expect(reached).not.toContain(i)
      expect(new Set(reached).size).toBe(4)
    }
  })
})
