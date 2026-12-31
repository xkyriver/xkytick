import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The palette of app.css stays readable in both modes (WCAG: text 4.5, signs 3).
const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8')
const [light, dark] = css.split('@media (prefers-color-scheme: dark)').map((part) => Object.fromEntries([...part.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]])))

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

describe.each([['light', light], ['dark', dark]])('colours in %s mode', (_, c) => {
  it.each([
    ['ink', 'bg'], ['ink', 'card'], ['muted', 'bg'], ['muted', 'card'], ['brand', 'bg'], ['brand', 'card'], ['brand-ink', 'brand'],
    ['green', 'card'], ['yellow', 'card'], ['red', 'card'], ['green', 'green-bg'], ['yellow', 'yellow-bg'], ['red', 'red-bg'], ['late', 'late-bg'],
  ])('%s reads on %s', (a, b) => expect(contrast(c[a], c[b])).toBeGreaterThanOrEqual(4.5))
  it('the star shows', () => {
    expect(contrast(c.star, c.card)).toBeGreaterThanOrEqual(3)
    expect(contrast(c.star, c.bg)).toBeGreaterThanOrEqual(3)
  })
})

it('dark is the same when chosen and when the device asks for it', () => {
  const block = (start: string) => css.slice(css.indexOf(start)).split('}')[0].match(/--[\w-]+: [^;]+;/g)
  expect(block(":root[data-appearance='dark']")).toEqual(block('@media (prefers-color-scheme: dark)'))
})

it('white reads along the whole top bar', () => {
  const stops = /--sky: .*?(#\w{6}), (#\w{6})/.exec(css)!.slice(1)
  for (const s of stops) expect(contrast('#ffffff', s)).toBeGreaterThanOrEqual(4.5)
})
