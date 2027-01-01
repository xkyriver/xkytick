import { beforeEach, describe, expect, it } from 'vitest'
import { clearProblems, compose, details, gmail, gmailApp, mailto, noteProblem, problemKind, SUPPORT, type Context } from './report'

const context: Context = { version: '9.9.9', userAgent: 'Fictional/1.0', language: 'pt-PT', installed: true, online: true, live: false, alerts: 'granted' }
const at = (m: number) => new Date(Date.UTC(2026, 11, 31, 10, m, 42))
beforeEach(clearProblems)

describe('problem report', () => {
  it('names errors by kind, never by their text', () => {
    expect(problemKind(Object.assign(new Error('secret'), { code: 'conflict' }))).toBe('conflict')
    expect(problemKind(new TypeError('Rita is not defined'))).toBe('TypeError')
    for (const odd of ['Rita', null, undefined, { code: 'two words' }, { code: 'a'.repeat(41) }]) expect(problemKind(odd)).toBe('other')
    noteProblem(new TypeError('Rita is not defined'), at(1))
    expect(details(context)).not.toContain('Rita')
  })

  it('counts repeated errors and keeps the last ten', () => {
    noteProblem({ code: 'offline' }, at(1))
    noteProblem({ code: 'offline' }, at(2))
    expect(details(context)).toContain('- 2026-12-31T10:02Z offline (2 times)')
    for (let i = 0; i < 12; i++) noteProblem({ code: `kind${'abcdefghijkl'[i]}` }, at(3))
    expect(details(context).match(/^- /gm)).toHaveLength(10)
    expect(details(context)).not.toContain('offline')
  })

  it('goes to the support address, whole or not at all', () => {
    const body = compose('  Não toca & não vibra?\nNada.  ', details(context))
    const mail = new URL(mailto('XkyTick', body)!)
    expect(mail.pathname).toBe(SUPPORT)
    expect(mail.searchParams.get('body')).toBe(body.replaceAll('\n', '\r\n'))
    expect(compose(' Olá ', null)).toBe('Olá')
    expect(mailto('x', 'a'.repeat(2000))).toBeNull()
  })

  it('opens Gmail after Google asks which account to use, with the text whole', () => {
    const body = compose('Não toca & não vibra? 100% = já + nada\nFim.', details(context))
    const chooser = new URL(gmail('XkyTick: problema & avisos', body)!)
    expect(chooser.origin + chooser.pathname).toBe('https://accounts.google.com/AccountChooser')
    expect([...chooser.searchParams.keys()]).toEqual(['service', 'continue'])
    const mail = new URL(chooser.searchParams.get('continue')!)
    expect(mail.origin).toBe('https://mail.google.com')
    expect(['to', 'su', 'body'].map((k) => mail.searchParams.get(k))).toEqual([SUPPORT, 'XkyTick: problema & avisos', body])
    expect(mail.searchParams.has('authuser')).toBe(false)
  })

  it('opens the app on a phone, with the same text', () => {
    const body = compose('Não toca & não vibra?\nFim + 100%.', details(context))
    const app = gmailApp('XkyTick: problema', body, true)!
    expect(app).toMatch(/^googlegmail:\/\/\/co\?/)
    const sent = new URLSearchParams(app.slice(app.indexOf('?')))
    expect(['to', 'subject', 'body'].map((k) => sent.get(k))).toEqual([SUPPORT, 'XkyTick: problema', body.replaceAll('\n', '\r\n')])
    expect(gmailApp('XkyTick: problema', body, false)).toBe(mailto('XkyTick: problema', body))
    for (const ios of [true, false]) expect(gmailApp('x', 'a'.repeat(2000), ios)).toBeNull()
  })

  it('measures the whole address: accents take more room', () => {
    const longest = (letter: string) => {
      let n = 0
      while (gmail('x', letter.repeat(n + 1))) n++
      return gmail('x', letter.repeat(n))!.length
    }
    for (const letter of ['a', 'ã']) expect(longest(letter)).toBeLessThanOrEqual(6000)
    expect(gmail('x', 'a'.repeat(3000))).not.toBeNull()
    expect(gmail('x', 'ã'.repeat(3000))).toBeNull()
  })
})
