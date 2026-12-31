// Rasterizes public/favicon.svg into the PNG icons the manifest and iOS need.
// Uses a locally installed Chromium through playwright-core (no download).
// Usage: CHROMIUM=/path/to/chromium node scripts/icons.mjs
import { chromium } from 'playwright-core'
import { readFile, writeFile } from 'node:fs/promises'

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const page = await browser.newPage()

/** `square`: the sky fills the corners; `art`: size of the drawing within it. */
async function render(file, size, { square = false, art = 1 } = {}) {
  let picture = svg.replace('<svg ', `<svg width="${size}" height="${size}" `)
  if (square) picture = picture.replace('rx="112"', '')
  picture = picture.replace('<g id="art">', `<g transform="translate(256 256) scale(${art}) translate(-256 -256)">`)
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<html><body style="margin:0">${picture.replace('<svg ', '<svg style="display:block" ')}</body></html>`)
  await writeFile(new URL(`../public/${file}`, import.meta.url), await page.screenshot({ omitBackground: !square }))
  console.log(file, size)
}

await render('icon-192.png', 192)
await render('icon-512.png', 512)
// Maskable: Android may cut it to a circle, so the drawing stays inside the 80% safe zone.
await render('icon-maskable-512.png', 512, { square: true, art: 0.82 })
// iOS ignores transparency and rounds corners itself.
await render('apple-touch-icon.png', 180, { square: true })
await browser.close()
