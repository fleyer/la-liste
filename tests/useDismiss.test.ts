import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { useDismiss } from '@/composables/useDismiss'

afterEach(() => { document.body.innerHTML = '' })

describe('useDismiss', () => {
  function setup() {
    const open = ref(true)
    const wrapper = mount(defineComponent({
      setup() {
        const root = ref<HTMLElement | null>(null)
        useDismiss(root, open)
        return () => h('div', { ref: root }, [h('button')])
      },
    }), { attachTo: document.body })
    return { open, wrapper }
  }
  const press = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key }))
  const pointer = (el: Element) => el.dispatchEvent(new Event('pointerdown', { bubbles: true }))

  it('reste ouvert au clic à l’intérieur, se ferme au clic à l’extérieur', () => {
    const { open, wrapper } = setup()
    pointer(wrapper.find('button').element)
    expect(open.value).toBe(true)
    pointer(document.body)
    expect(open.value).toBe(false)
  })
  it('se ferme avec Échap seulement', () => {
    const { open } = setup()
    press('a')
    expect(open.value).toBe(true)
    press('Escape')
    expect(open.value).toBe(false)
  })
  it('n’écoute plus après le démontage', () => {
    const { open, wrapper } = setup()
    wrapper.unmount()
    press('Escape'); pointer(document.body)
    expect(open.value).toBe(true)
  })
})
