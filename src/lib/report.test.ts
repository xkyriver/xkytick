import { beforeEach, describe, expect, it } from 'vitest'
import { clearProblems, compose, details, gmail, mailto, noteProblem, problemKind, SUPPORT, type Context } from './report'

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
    const web = new URL(gmail('XkyTick', body)!)
    expect([web.searchParams.get('to'), web.searchParams.get('body')]).toEqual([SUPPORT, body])
    expect(compose(' Olá ', null)).toBe('Olá')
    expect([mailto('x', 'a'.repeat(2000)), gmail('x', 'a'.repeat(6000))]).toEqual([null, null])
  })
})
