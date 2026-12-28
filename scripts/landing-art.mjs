// Draws the pictures of the landing page (public/landing/) from the app's own
// themes, so both always show the same characters. Run it again when a theme
// changes: node scripts/landing-art.mjs
import { writeFile } from 'node:fs/promises'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, plugins: [svelte()], server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' })
try {
  const { render } = await vite.ssrLoadModule('svelte/server')
  const load = async (name) => (await vite.ssrLoadModule(`/src/ui/child/theme/${name}.svelte`)).default
  const [Scene, Mascot] = [await load('Scene'), await load('Mascot')]
  const { THEMES } = await vite.ssrLoadModule('/src/lib/theme.svelte.ts')
  const save = async (name, component, props, viewBox) => {
    const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(render(component, { props }).body)[1].replace(/<!--[\s\S]*?-->/g, '').replace(/ class="[^"]*"/g, '')
    await writeFile(new URL(`../public/landing/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>\n`)
    console.log(`${name}.svg`)
  }
  // The strip of each scene with the characters, as the child's overview shows it.
  for (const theme of THEMES) if (theme !== 'plain') await save(theme, Scene, { theme, mood: 'happy' }, '0 557 375 240')
  for (const mood of ['hello', 'happy']) await save(`alien-${mood}`, Mascot, { theme: 'space', mood }, '0 0 120 120')
} finally {
  await vite.close()
}
