import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useOnVisible } from '@/composables/useOnVisible'

afterEach(() => { vi.restoreAllMocks() })

describe('useOnVisible', () => {
  it('appelle le callback au retour sur l’onglet, jusqu’au démontage', () => {
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const callback = vi.fn()
    const wrapper = mount(defineComponent({ setup() { useOnVisible(callback); return () => h('div') } }))
    const change = () => document.dispatchEvent(new Event('visibilitychange'))
    change()
    expect(callback).not.toHaveBeenCalled()
    state.mockReturnValue('visible'); change()
    expect(callback).toHaveBeenCalledTimes(1)
    wrapper.unmount(); change()
    expect(callback).toHaveBeenCalledTimes(1)
  })
})
