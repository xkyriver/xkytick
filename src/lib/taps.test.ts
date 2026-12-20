// Review 1 · a transient error must not lose the child's «Já terminei!» (C03).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent: { cmd: Record<string, unknown>; key: string }[] = []
let answer: () => Promise<Record<string, unknown>> = async () => ({ status: 'applied' })

vi.mock('./clock.svelte', () => ({ serverNow: () => 1_000_000 }))
vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api')
  return {
    ...actual,
    command: async (cmd: Record<string, unknown>, key: string) => {
      sent.push({ cmd: structuredClone(cmd), key })
      return answer()
    },
  }
})

const { ApiError } = await import('./api')
const taps = await import('./taps')

beforeEach(() => {
  sent.length = 0
})

describe('tap queue', () => {
  it('keeps the tap after a 503 and resends the identical request', async () => {
    answer = async () => {
      throw new ApiError('unexpected', 503)
    }
    taps.tap('task-1', 1, 0)
    await taps.flushTaps()
    expect(taps.pendingFor('task-1', 1, 0)).not.toBeNull()

    answer = async () => ({ status: 'applied' })
    await new Promise((r) => setTimeout(r, 20))
    await taps.flushTaps()
    expect(taps.pendingFor('task-1', 1, 0)).toBeNull()
    const declares = sent.filter((s) => s.cmd.taskId === 'task-1')
    expect(declares.length).toBeGreaterThanOrEqual(2)
    // Same key and the same body on every try, so the server can match its stored result.
    expect(new Set(declares.map((s) => s.key)).size).toBe(1)
    expect(new Set(declares.map((s) => JSON.stringify(s.cmd))).size).toBe(1)
  })

  it('keeps the tap after 429 and after a network failure', async () => {
    for (const e of [new ApiError('unexpected', 429), new ApiError('offline', 0)]) {
      answer = async () => {
        throw e
      }
      taps.tap(`task-${e.status}`, 1, 0)
      await taps.flushTaps()
      expect(taps.pendingFor(`task-${e.status}`, 1, 0)).not.toBeNull()
    }
    answer = async () => ({ status: 'applied' })
    await taps.flushTaps()
    expect(taps.pendingTaps()).toEqual([])
  })

  it('drops the tap on a definitive answer and reports it', async () => {
    const outcomes: string[] = []
    const off = taps.onTapOutcome((_, o) => outcomes.push(o))
    answer = async () => {
      throw new ApiError('notFound', 404)
    }
    taps.tap('task-gone', 1, 0)
    await taps.flushTaps()
    expect(taps.pendingFor('task-gone', 1, 0)).toBeNull()
    expect(outcomes).toContain('refused')
    off()
  })

  it('a second caller waits for the send already in progress', async () => {
    let release: () => void = () => undefined
    answer = () => new Promise((r) => (release = () => r({ status: 'applied' })))
    taps.tap('task-slow', 1, 0)
    let waited = false
    const second = taps.flushTaps().then(() => (waited = true))
    await new Promise((r) => setTimeout(r, 10))
    expect(waited).toBe(false)
    release()
    await second
    expect(waited).toBe(true)
    expect(taps.pendingFor('task-slow', 1, 0)).toBeNull()
  })

  it('classifies errors', () => {
    expect(taps.isTransient(new ApiError('offline', 0))).toBe(true)
    expect(taps.isTransient(new ApiError('unexpected', 500))).toBe(true)
    expect(taps.isTransient(new ApiError('unexpected', 429))).toBe(true)
    expect(taps.isTransient(new ApiError('wrongState', 409))).toBe(false)
    expect(taps.isTransient(new ApiError('signedOut', 401))).toBe(false)
  })
})

describe('Review 2.1 · reopening the app with an empty queue', () => {
  it('a tap after an empty flush still reaches the server', async () => {
    answer = async () => ({ status: 'applied' })
    await taps.flushTaps() // as at an authenticated start-up, nothing to send
    await taps.flushTaps()
    taps.tap('task-after-reopen', 1, 0)
    await taps.flushTaps()
    expect(sent.some((s) => s.cmd.taskId === 'task-after-reopen')).toBe(true)
    expect(taps.pendingFor('task-after-reopen', 1, 0)).toBeNull()
  })
  // Review 7.2 · the round on screen travels with the tap.
  it('sends the round with the tap and does not reuse it after the parent sends the task back', async () => {
    answer = async () => {
      throw new ApiError('unexpected', 503)
    }
    taps.tap('task-round', 1, 0)
    await taps.flushTaps()
    expect(taps.pendingFor('task-round', 1, 0)).not.toBeNull()
    expect(taps.pendingFor('task-round', 1, 1)).toBeNull()
    const later = taps.tap('task-round', 1, 1)
    expect(later.round).toBe(1)
    answer = async () => ({ status: 'applied' })
    await new Promise((r) => setTimeout(r, 20))
    await taps.flushTaps()
    const rounds = sent.filter((x) => x.cmd.taskId === 'task-round').map((x) => x.cmd.round)
    expect(new Set(rounds)).toEqual(new Set([0, 1]))
  })

  it('a tap stored by an older version, without a round, is sent without one', async () => {
    answer = async () => ({ status: 'stale' })
    taps.tap('task-old', 1, undefined as unknown as number)
    await taps.flushTaps()
    const old = sent.filter((x) => x.cmd.taskId === 'task-old')
    expect(old).toHaveLength(1)
    expect('round' in old[0].cmd).toBe(false)
  })
})
