import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { debounce, RELOAD_DELAY } from '@/lib/debounce'

describe('debounce', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('une rafale ne déclenche qu\'un appel, après le calme', () => {
    const fn = vi.fn(); const run = debounce(fn)
    for (let i = 0; i < 20; i++) run()
    vi.advanceTimersByTime(RELOAD_DELAY - 1)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('cancel abandonne l\'appel en attente', () => {
    const fn = vi.fn(); const run = debounce(fn)
    run(); run.cancel()
    vi.advanceTimersByTime(RELOAD_DELAY)
    expect(fn).not.toHaveBeenCalled()
  })
})
