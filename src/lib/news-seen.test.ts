import { describe, expect, it } from 'vitest'
import type { Release } from './news'
import { unseen } from './news-seen'

const release = (version: string, date = '2027-01-10'): Release => ({ version, date, news: { 'pt-PT': ['x'], 'en-US': ['x'] } })
const news = [release('0.10.1'), release('0.10.0'), release('0.9.0', '2027-01-02'), release('0.8.0', '2027-01-01')]
const versions = (seen: string | null, since = 0) => unseen(news, seen, since).map((r) => r.version)

describe('notice of what is new', () => {
  it('tells everything missed, compared by number, and leaves simple fixes out', () => {
    expect(versions('0.8.0')).toEqual(['0.10.0', '0.9.0'])
    expect(versions('0.9.3')).toEqual(['0.10.0'])
  })
  it('tells each version once, and nothing for a simple fix', () => {
    expect(versions('0.10.0')).toEqual([])
    expect(versions('0.10.1')).toEqual([])
  })
  it('tells nothing on a first use, and only the latest to a device from before the notice', () => {
    expect(versions(null, Date.parse('2027-01-10T09:00Z'))).toEqual([])
    expect(versions(null, Date.parse('2027-01-09T09:00Z'))).toEqual(['0.10.0'])
    expect(versions('odd', Date.parse('2027-01-09T09:00Z'))).toEqual(['0.10.0'])
  })
})
