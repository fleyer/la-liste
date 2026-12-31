import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useTheme } from '@/composables/useTheme'
import { THEME_KEY } from '@/lib/theme'

let dark = false
let listeners: Array<() => void> = []
beforeEach(() => {
  dark = false; listeners = []; localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return dark },
    addEventListener: (_: string, f: () => void) => { listeners.push(f) },
    removeEventListener: (_: string, f: () => void) => { listeners = listeners.filter((x) => x !== f) },
  }))
})
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); document.documentElement.removeAttribute('data-theme') })

function setup() {
  let api!: ReturnType<typeof useTheme>
  const wrapper = mount(defineComponent({ setup() { api = useTheme(); return () => h('div') } }))
  return { ...api, wrapper }
}
const systemChange = (v: boolean) => { dark = v; listeners.forEach((f) => f()) }

describe('useTheme', () => {
  it('suit le système tant qu’aucun choix n’est fait', () => {
    const { theme } = setup()
    expect(theme.value).toBe('light')
    systemChange(true)
    expect(theme.value).toBe('dark')
  })
  it('mémorise le choix, qui l’emporte ensuite sur le système', () => {
    const { theme, toggleTheme } = setup()
    toggleTheme()
    expect(theme.value).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    systemChange(false)
    expect(theme.value).toBe('dark')
  })
  it('n’écoute plus le système après le démontage', () => {
    const { wrapper } = setup()
    wrapper.unmount()
    expect(listeners).toHaveLength(0)
  })
})
