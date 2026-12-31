import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { DONE_MS, useSyncIndicator } from '@/composables/useSyncIndicator'
import { useNetwork } from '@/stores/network'

beforeEach(() => { setActivePinia(createPinia()); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function setup() {
  const network = useNetwork()
  network.online = true; network.syncing = false; network.pending = 0
  let api!: ReturnType<typeof useSyncIndicator>
  const wrapper = mount(defineComponent({ setup() { api = useSyncIndicator(); return () => h('div') } }))
  return { ...api, network, wrapper }
}

describe('useSyncIndicator', () => {
  it('passe par « en cours » puis « terminé » avant de revenir au repos', async () => {
    const { sync, syncLabel, network } = setup()
    network.pending = 1; await nextTick()
    expect(sync.value).toBe('syncing')
    expect(syncLabel.value).toBe('Synchronisation…')
    network.pending = 0; await nextTick()
    expect(sync.value).toBe('done')
    expect(syncLabel.value).toBe('Synchronisé')
    vi.advanceTimersByTime(DONE_MS)
    expect(sync.value).toBe('idle')
    expect(syncLabel.value).toBe('')
  })
  it('n’annonce pas « terminé » si la connexion est coupée', async () => {
    const { sync, network } = setup()
    network.pending = 1; await nextTick()
    network.online = false; await nextTick()
    expect(sync.value).toBe('idle')
  })
  it('annule le minuteur au démontage', async () => {
    const { sync, network, wrapper } = setup()
    network.pending = 1; await nextTick()
    network.pending = 0; await nextTick()
    wrapper.unmount()
    vi.advanceTimersByTime(DONE_MS)
    expect(sync.value).toBe('done') // le minuteur ne s'est pas déclenché
  })
})
