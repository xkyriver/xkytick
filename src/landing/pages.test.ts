import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// What every public page must have (docs/CONVENTIONS.md of xkyriver.com, 4 and 5).
const SITE = 'https://xkytick.xkyriver.com'
const SLOGAN = { en: 'Timed tasks for parents and kids', pt: 'Tarefas com tempo, para pais e filhos' }
const read = (file: string) => readFileSync(file, 'utf8')

describe.each(['/', '/privacy/', '/terms/', '/pt/', '/pt/privacy/', '/pt/terms/'])('%s', (path) => {
  const html = read(`${path.slice(1)}index.html`)
  const pt = path.startsWith('/pt/')
  const english = pt ? path.slice(3) : path
  const property = (name: string) => new RegExp(`<meta property="${name}" content="([^"]+)"`).exec(html)?.[1]

  it('says its language and where the other one is', () => {
    expect(html).toContain(`<html lang="${pt ? 'pt-PT' : 'en'}">`)
    expect(html).toContain(`<link rel="canonical" href="${SITE}${path}" />`)
    for (const [lang, to] of [['en', english], ['pt-PT', `/pt${english}`], ['x-default', english]]) expect(html).toContain(`hreflang="${lang}" href="${SITE}${to}"`)
    expect(html).toContain('<meta name="theme-color"')
  })

  it('has a whole share card in its language', () => {
    expect(property('og:title')).toBe(/<title>([^<]+)/.exec(html)?.[1])
    expect(property('og:url')).toBe(SITE + path)
    expect(property('og:image')).toBe(`${SITE}/${pt ? 'og-pt' : 'og'}.png`)
    expect(property('og:locale')).toBe(pt ? 'pt_PT' : 'en_US')
    expect(property('og:locale:alternate')).toBe(pt ? 'en_US' : 'pt_PT')
    for (const name of ['type', 'site_name', 'description', 'image:width', 'image:height', 'image:alt']) expect(property(`og:${name}`), name).toBeTruthy()
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />')
  })
})

it('uses one slogan in the title, at the top of the page and in the share image', () => {
  for (const [page, image, slogan] of [['index.html', 'en', SLOGAN.en], ['pt/index.html', 'pt', SLOGAN.pt]]) {
    expect(read(page)).toContain(`<title>XkyTick — ${slogan}</title>`)
    expect(read(page)).toContain(`<p class="eyebrow">${slogan}</p>`)
    expect(read(`scripts/og/og-${image}.html`)).toContain(slogan)
  }
})

it('has every icon, with the names shared by the XKYRIVER apps', () => {
  for (const file of ['favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) expect(existsSync(`public/${file}`), file).toBe(true)
  const { icons } = JSON.parse(read('public/manifest.webmanifest')) as { icons: { src: string }[] }
  for (const { src } of icons) expect(existsSync(`public${src}`), src).toBe(true)
})
