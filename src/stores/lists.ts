import { defineStore } from 'pinia'
import { ref } from 'vue'
import { repo } from '@/lib'
import { debounce } from '@/lib/debounce'
import type { ListSummary } from '@/lib/types'

export const useLists = defineStore('lists', () => {
  const lists = ref<ListSummary[]>([])
  const loading = ref(true) // vrai jusqu'au premier chargement : sinon « Aucune liste » clignote avant l'arrivée des données
  const error = ref('')

  const pending = ref<ListSummary[]>([]) // listes affichées avant leur création effective (stratégie optimiste)
  const fresh = ref<string[]>([]) // ids des listes créées pendant cette visite : badge « Nouveau »

  async function load() {
    try { lists.value = [...pending.value, ...(await repo.fetchLists())]; error.value = '' }
    catch (e) { error.value = (e as Error).message }
    finally { loading.value = false }
  }
  /** Affiche la liste tout de suite, puis la crée ; en cas d'échec elle disparaît et l'erreur est propagée. */
  async function create(name: string, ownerId: string) {
    const tmp: ListSummary = { id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: name.trim(), owner_id: ownerId,
      invite_code: '', created_at: new Date().toISOString(), total: 0, remaining: 0, members: 1 }
    pending.value = [tmp, ...pending.value]; lists.value = [tmp, ...lists.value]
    try {
      const l = await repo.createList(tmp.name)
      fresh.value = [...fresh.value, l.id]
      pending.value = pending.value.filter((p) => p.id !== tmp.id)
      await load(); return l
    } catch (e) {
      pending.value = pending.value.filter((p) => p.id !== tmp.id)
      lists.value = lists.value.filter((p) => p.id !== tmp.id)
      throw e
    }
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
  function stop() { off?.(); off = null; fresh.value = [] }
  return { lists, loading, error, pending, fresh, load, create, rename, remove, watch, stop }
})
