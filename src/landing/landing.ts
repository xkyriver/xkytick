// The landing page's language links and the two small screens to try. The page
// reads and links without this script. The texts of every step are in the HTML;
// here only the step, the clock and the balance change.

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-set-lang]')) {
  link.addEventListener('click', () => {
    try {
      // The same key and values as the app's own language.
      localStorage.setItem('xkytick.lang', link.dataset.setLang === 'pt-PT' ? 'pt-PT' : 'en-US')
    } catch {
      // no storage: the link still goes to the other language
    }
  })
}

// The page invites people to register only while that is possible.
if (document.querySelector('.if-open'))
  void fetch('/api/registrations')
    .then((r) => r.json() as Promise<{ open?: boolean }>)
    .then((r) => r.open === true && document.documentElement.setAttribute('data-open', ''))
    .catch(() => undefined)

const TOTAL = 5 * 60
const demo = document.getElementById('demo')
if (demo) {
  let used = 0 // seconds already counted before the clock last started
  let from = performance.now()
  const put = (name: string, text: string) => demo.querySelectorAll(`[data-${name}]`).forEach((e) => (e.textContent = text))
  const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  const bar = demo.querySelector<HTMLElement>('[data-bar]')

  const tick = () => {
    if (demo.dataset.step !== 'run') return
    const s = Math.min(TOTAL, used + Math.floor((performance.now() - from) / 1000))
    put('left', clock(TOTAL - s))
    put('took', clock(s))
    if (bar) bar.style.width = `${100 - (s / TOTAL) * 100}%`
  }

  demo.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-go]')
    if (!button) return
    const go = button.dataset.go
    tick()
    if (go === 'wait') used = Math.min(TOTAL, used + Math.floor((performance.now() - from) / 1000))
    if (go === 'again') used = 0
    if (go === 'again' || go === 'run') from = performance.now()
    demo.dataset.step = go === 'again' ? 'run' : go
    put('balance', go === 'done' ? '16' : '14')
    tick()
    // The button just used is gone: the keyboard goes on from the next one.
    ;[...demo.querySelectorAll<HTMLElement>('[data-go]')].find((b) => b.offsetParent)?.focus({ preventScroll: true })
  })
  setInterval(tick, 250)
}
