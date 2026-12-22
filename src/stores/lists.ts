import { defineStore } from 'pinia'
import { ref } from 'vue'
import { repo } from '@/lib'
import { debounce } from '@/lib/debounce'
import type { ListSummary } from '@/lib/types'

export const useLists = defineStore('lists', () => {
  const lists = ref<ListSummary[]>([])
  const loading = ref(true) // vrai jusqu'au premier chargement : sinon « Aucune liste » clignote avant l'arrivée des données
  const error = ref('')

  async function load() {
    try { lists.value = await repo.fetchLists(); error.value = '' }
    catch (e) { error.value = (e as Error).message }
    finally { loading.value = false }
  }
  async function create(name: string) {
    const l = await repo.createList(name.trim()); await load(); return l
  }
  async function rename(id: string, name: string) { await repo.renameList(id, name.trim()); await load() }
  async function remove(id: string) { await repo.deleteList(id); await load() }

  let off: (() => void) | null = null
  function watch() {
    stop(); loading.value = true; void load()
    const reload = debounce(() => void load())
    const unsubscribe = repo.subscribe(null, reload)
    off = () => { reload.cancel(); unsubscribe() }
  }
  function stop() { off?.(); off = null }
  return { lists, loading, error, load, create, rename, remove, watch, stop }
})
