import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { repo } from '@/lib'
import { buildSections, counts } from '@/lib/logic'
import type { Group, Item, List } from '@/lib/types'

export const useDetail = defineStore('detail', () => {
  const list = ref<List | null>(null)
  const groups = ref<Group[]>([])
  const items = ref<Item[]>([])
  const loading = ref(true)
  const notFound = ref(false)
  const error = ref('')
  const sections = computed(() => buildSections(groups.value, items.value, 'all'))
  const stats = computed(() => counts(items.value))

  async function load(id: string) {
    try {
      const d = await repo.fetchDetail(id)
      if (!d) { notFound.value = true; list.value = null; return }
      notFound.value = false
      list.value = d.list; groups.value = d.groups; items.value = d.items; error.value = ''
    } catch (e) { error.value = (e as Error).message }
    finally { loading.value = false }
  }

  /** Applique une mise à jour optimiste ; rollback + message si le serveur refuse. */
  async function optimistic(apply: () => void, call: () => Promise<unknown>) {
    const snap = { g: groups.value, i: items.value }
    apply()
    try { await call() }
    catch (e) { groups.value = snap.g; items.value = snap.i; error.value = (e as Error).message }
  }

  async function addItem(name: string, quantity: string | null, groupId: string | null = null) {
    if (!list.value || !name.trim()) return
    try {
      const it = await repo.addItem(list.value.id, name.trim(), quantity?.trim() || null, groupId)
      if (!items.value.some((x) => x.id === it.id)) items.value = [...items.value, it]
    } catch (e) { error.value = (e as Error).message }
  }
  const patchLocal = (id: string, p: Partial<Item>) => {
    items.value = items.value.map((i) => (i.id === id ? { ...i, ...p } : i))
  }
  function toggle(item: Item) {
    const checked = !item.checked
    return optimistic(() => patchLocal(item.id, { checked, checked_at: checked ? new Date().toISOString() : null }),
      () => repo.updateItem(item.id, { checked }))
  }
  function updateItem(id: string, p: Partial<Pick<Item, 'name' | 'quantity' | 'group_id'>>) {
    return optimistic(() => patchLocal(id, p), () => repo.updateItem(id, p))
  }
  function removeItem(id: string) {
    return optimistic(() => { items.value = items.value.filter((i) => i.id !== id) }, () => repo.deleteItems([id]))
  }
  function setChecked(ids: string[], checked: boolean) {
    if (!ids.length) return
    return optimistic(() => items.value = items.value.map((i) => (ids.includes(i.id) ? { ...i, checked } : i)),
      () => repo.setChecked(ids, checked))
  }
  const uncheckAll = () => setChecked(items.value.filter((i) => i.checked).map((i) => i.id), false)
  function removeChecked() {
    const ids = items.value.filter((i) => i.checked).map((i) => i.id)
    return optimistic(() => { items.value = items.value.filter((i) => !i.checked) }, () => repo.deleteItems(ids))
  }
  async function rename(name: string) {
    if (!list.value || !name.trim()) return
    const old = list.value
    list.value = { ...old, name: name.trim() }
    try { await repo.renameList(old.id, name.trim()) } catch (e) { list.value = old; error.value = (e as Error).message }
  }

  function reset() { list.value = null; groups.value = []; items.value = []; loading.value = true; notFound.value = false; error.value = '' }
  return { list, groups, items, loading, notFound, error, sections, stats,
    load, addItem, toggle, updateItem, removeItem, setChecked, uncheckAll, removeChecked, rename, reset }
})
