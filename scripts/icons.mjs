// Rasterises public/icon.svg into the PNG icons the manifest and iOS need.
// Uses a locally installed Chromium through playwright-core (no download).
// Usage: CHROMIUM=/path/to/chromium node scripts/icons.mjs
import { chromium } from 'playwright-core'
import { readFile, writeFile } from 'node:fs/promises'

const svg = await readFile(new URL('../public/icon.svg', import.meta.url), 'utf8')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
const page = await browser.newPage()

async function render(file, size, { pad = 0, bg = 'transparent' } = {}) {
  await page.setViewportSize({ width: size, height: size })
  const inner = size - pad * 2
  await page.setContent(
    `<html><body style="margin:0;background:${bg};width:${size}px;height:${size}px;display:grid;place-items:center">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
  )
  const png = await page.screenshot({ omitBackground: bg === 'transparent', clip: { x: 0, y: 0, width: size, height: size } })
  await writeFile(new URL(`../public/${file}`, import.meta.url), png)
  console.log(file, size)
}

await render('icon-192.png', 192)
await render('icon-512.png', 512)
// Maskable: full-bleed background, artwork inside the 80% safe zone.
await render('icon-maskable-512.png', 512, { pad: 52, bg: '#0f5c4c' })
// iOS ignores transparency and rounds corners itself.
await render('apple-touch-icon.png', 180, { pad: 0, bg: '#0f5c4c' })
await browser.close()
