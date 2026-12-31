import { computed, onUnmounted, ref, watch } from 'vue'
import { useNetwork } from '@/stores/network'

export const DONE_MS = 1500

/** État de la synchronisation : en cours, puis terminée pendant un instant, puis au repos. */
export function useSyncIndicator() {
  const network = useNetwork()
  const sync = ref<'idle' | 'syncing' | 'done'>('idle')
  let doneTimer: ReturnType<typeof setTimeout> | null = null
  const clearDone = () => { if (doneTimer) { clearTimeout(doneTimer); doneTimer = null } }
  watch(() => network.online && (network.syncing || network.pending > 0), (active) => {
    clearDone()
    if (active) sync.value = 'syncing'
    else if (sync.value === 'syncing' && network.online && !network.pending) { // terminé (et non interrompu par une coupure)
      sync.value = 'done'
      doneTimer = setTimeout(() => { sync.value = 'idle'; doneTimer = null }, DONE_MS)
    } else sync.value = 'idle'
  })
  onUnmounted(clearDone)
  const syncLabel = computed(() => (sync.value === 'syncing' ? 'Synchronisation…' : sync.value === 'done' ? 'Synchronisé' : ''))
  return { sync, syncLabel }
}
