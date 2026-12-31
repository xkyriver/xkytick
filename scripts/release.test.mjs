import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { problems } from './release.mjs'

const good = { version: '0.10.0', tags: ['v0.1.0', 'v0.9.1', ''], changelog: '# Changelog\n\n## 0.10.0 – 2027-01-01\n', news: "{ version: '0.10.0' }", dirty: false, branch: 'main', pushed: true, controller: 'Fictional Name' }

describe('publication guard', () => {
  it('accepts a newer version, compared by number and not by text', () => {
    expect(problems(good)).toEqual([])
  })
  it('lets a fix go without news, but not with news of a later version', () => {
    const fix = { ...good, version: '0.10.1', changelog: '## 0.10.1 (2027-01-02)\n' }
    expect(problems(fix)).toEqual([])
    expect(problems({ ...fix, news: "{ version: '0.11.0' }" })).toHaveLength(1)
    expect(problems({ ...fix, news: '' })).toHaveLength(1)
  })
  it('refuses the same or an older version', () => {
    expect(problems({ ...good, tags: ['v0.10.0'] })).toHaveLength(1)
    expect(problems({ ...good, tags: ['v1.0.0', 'v0.2.0'] })).toHaveLength(1)
  })
  it.each([{ changelog: '## 0.10.01 –' }, { news: "version: '0.9.1' version: '0.10.0'" }, { dirty: true }, { branch: 'test' }, { pushed: false }, { controller: '' }])('refuses %o', (change) => {
    expect(problems({ ...good, ...change })).toHaveLength(1)
  })
  it('has the changelog and the news of the current version', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(problems({ ...good, version, tags: [], changelog: readFileSync('CHANGELOG.md', 'utf8'), news: readFileSync('src/lib/news.ts', 'utf8') })).toEqual([])
  })
})
