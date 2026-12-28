import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const ORIGIN = 'https://xkytick.test'

/** Runs the real service worker with a network and a store of our own. */
function start(network) {
  const stores = new Map()
  const on = {}
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const kept = stores.get(name)
    return { addAll: async () => undefined, put: async (req, res) => void kept.set(req.url ?? req, res) }
  }
  const caches = {
    open: async (name) => open(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (req) => [...stores.values()].map((s) => s.get(req.url ?? req)).find(Boolean)?.clone(),
  }
  const self = { location: { origin: ORIGIN }, addEventListener: (type, fn) => (on[type] = fn), skipWaiting: async () => undefined, clients: { claim: async () => undefined } }
  new Function('self', 'caches', 'fetch', source)(self, caches, async () => network.answer.clone())
  return {
    open,
    stores,
    async get(path) {
      let answer
      on.fetch({ request: { method: 'GET', mode: 'no-cors', url: ORIGIN + path }, respondWith: (p) => (answer = p) })
      const text = await (await answer).text()
      await new Promise((r) => setTimeout(r))
      return text
    },
    async activate() {
      let done
      on.activate({ waitUntil: (p) => (done = p) })
      await done
    },
  }
}

const page = () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
const script = () => new Response('run()', { headers: { 'Content-Type': 'text/javascript' } })

it('never keeps a page in place of a file, so reloading brings the file', async () => {
  const network = { answer: page() }
  const sw = start(network)
  expect(await sw.get('/assets/index-new.js')).toBe('<!doctype html>')
  network.answer = script()
  expect(await sw.get('/assets/index-new.js')).toBe('run()')
  network.answer = page()
  expect(await sw.get('/assets/index-new.js')).toBe('run()') // the right file is kept
})

it('drops what an older version stored', async () => {
  const sw = start({ answer: script() })
  await sw.open('xkytick-shell-v3').put(`${ORIGIN}/assets/index-new.js`, page())
  await sw.activate()
  expect(sw.stores.has('xkytick-shell-v3')).toBe(false)
  expect(await sw.get('/assets/index-new.js')).toBe('run()')
})
