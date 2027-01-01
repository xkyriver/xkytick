import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Release } from './news'
import { markSeen, startingAt, toTell, unseen } from './news-seen'

const release = (version: string, date = '2027-01-10'): Release => ({ version, date, news: { 'pt-PT': ['x'], 'en-US': ['x'] } })
const news = [release('0.10.1'), release('0.10.0'), release('0.9.0', '2027-01-02'), release('0.8.0', '2027-01-01')]
const versions = (seen: string | null, since = 0) => unseen(news, seen, since).map((r) => r.version)

describe('notice of what is new', () => {
  it('tells everything missed since the last version seen, compared by number, and nothing older', () => {
    expect(versions('0.8.0')).toEqual(['0.10.1', '0.10.0', '0.9.0'])
    expect(versions('0.9.3')).toEqual(['0.10.1', '0.10.0'])
  })
  it('tells each version once, and nothing for a simple fix', () => {
    expect(versions('0.10.0')).toEqual([])
    expect(versions('0.10.1')).toEqual([])
  })
  it('tells nothing on a first use, and only the latest to a device from before the notice', () => {
    expect(versions(null, Date.parse('2027-01-10T09:00Z'))).toEqual([])
    expect(versions(null, Date.parse('2027-01-09T09:00Z'))).toEqual(['0.10.1', '0.10.0'])
    expect(versions('odd', Date.parse('2027-01-09T09:00Z'))).toEqual(['0.10.1', '0.10.0'])
  })
  it('opens from the oldest version not seen, or whole', () => {
    expect(startingAt(news, '0.9.0').map((r) => r.version)).toEqual(['0.10.1', '0.10.0', '0.9.0'])
    expect(startingAt(news, null)).toEqual(news)
    expect(startingAt(news, '9.9.9')).toEqual(news)
  })
})

describe('what the device keeps', () => {
  const keep = (value: string | null) => {
    const kept = { value }
    vi.stubGlobal('localStorage', { getItem: () => kept.value, setItem: (_: string, v: string) => (kept.value = v) })
    return kept
  }
  afterEach(() => vi.unstubAllGlobals())

  it('a new device starts at the current version, without a notice', () => {
    const kept = keep(null)
    expect(toTell(news, Date.parse('2027-01-11'))).toEqual([])
    expect(kept.value).toBe('0.10.1')
  })
  it('the notice stays until it is opened or closed, and then does not come back', () => {
    const kept = keep('0.9.0')
    expect(toTell(news, 0)).toHaveLength(2)
    expect(kept.value).toBe('0.9.0')
    markSeen(news)
    expect(kept.value).toBe('0.10.1')
    expect(toTell(news, 0)).toEqual([])
  })
  it('a fix not told comes with the next notice', () => {
    const kept = keep('0.10.0')
    expect(toTell(news, 0)).toEqual([])
    expect(kept.value).toBe('0.10.0')
    expect(toTell([release('0.11.0'), ...news], 0).map((r) => r.version)).toEqual(['0.11.0', '0.10.1'])
  })
})
