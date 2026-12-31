import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { LONG_PRESS_MS, MOVE_TOLERANCE, useLongPress } from '@/composables/useLongPress'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function setup(enabled?: () => boolean) {
  const onLongPress = vi.fn()
  let api!: ReturnType<typeof useLongPress>
  const wrapper = mount(defineComponent({ setup() { api = useLongPress(onLongPress, enabled); return () => h('div') } }))
  return { ...api, onLongPress, wrapper }
}
const at = (clientX: number, button = 0) => ({ button, clientX, clientY: 0 }) as PointerEvent

describe('useLongPress', () => {
  it('se déclenche après le délai, et signale une fois le clic à ignorer', () => {
    const { onDown, consumeFired, onLongPress } = setup()
    onDown(at(0))
    vi.advanceTimersByTime(LONG_PRESS_MS - 1)
    expect(onLongPress).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)
    expect(consumeFired()).toBe(true)
    expect(consumeFired()).toBe(false)
  })
  it('est annulé par un relâchement ou un déplacement', () => {
    const { onDown, onMove, cancel, onLongPress } = setup()
    onDown(at(0)); cancel()
    onDown(at(0)); onMove(at(MOVE_TOLERANCE + 1))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(onLongPress).not.toHaveBeenCalled()
  })
  it('tolère un petit déplacement', () => {
    const { onDown, onMove, onLongPress } = setup()
    onDown(at(0)); onMove(at(MOVE_TOLERANCE))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(onLongPress).toHaveBeenCalledTimes(1)
  })
  it('ignore le bouton secondaire et les appuis écartés', () => {
    const secondary = setup()
    secondary.onDown(at(0, 2))
    const disabled = setup(() => false)
    disabled.onDown(at(0))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(secondary.onLongPress).not.toHaveBeenCalled()
    expect(disabled.onLongPress).not.toHaveBeenCalled()
  })
  it('est annulé au démontage', () => {
    const { onDown, onLongPress, wrapper } = setup()
    onDown(at(0)); wrapper.unmount()
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(onLongPress).not.toHaveBeenCalled()
  })
})
