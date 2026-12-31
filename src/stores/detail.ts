import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { repo } from '@/lib'
import { CATALOG } from '@/lib/catalog'
import { buildSections, counts, flattenSections, allSelectedChecked, isAllDone, matchGroups, normalize, pruneIds, suggest, takenItems, toggleId, type HistoryEntry, type Suggestion } from '@/lib/logic'
import type { Change, Filter, Group, Item, List } from '@/lib/types'

export const useDetail = defineStore('detail', () => {
  const list = ref<List | null>(null)
  const groups = ref<Group[]>([])
  const items = ref<Item[]>([])
  const loading = ref(true)
  const notFound = ref(false)
  const error = ref('')
  const filter = ref<Filter>('all')
  // sélection multiple (spec 15) : locale à l'écran, jamais persistée
  const selected = ref<string[]>([])
  const selecting = computed(() => selected.value.length > 0)
  const selectedAllChecked = computed(() => allSelectedChecked(selected.value, items.value))
  const toggleSelect = (id: string) => { selected.value = toggleId(selected.value, id) }
  const startSelect = (id: string) => { if (!selected.value.includes(id)) selected.value = [...selected.value, id] }
  const clearSelection = () => { selected.value = [] }
  /** (Dé)sélectionne un lot d'articles (« tout sélectionner » d'un groupe). */
  function selectMany(ids: string[], on: boolean) {
    selected.value = on ? [...new Set([...selected.value, ...ids])] : selected.value.filter((x) => !ids.includes(x))
  }
  const filterKey = (id: string) => `filter:${id}`
  function setFilter(f: Filter) {
    filter.value = f; selected.value = []
    if (list.value) localStorage.setItem(filterKey(list.value.id), f)
  }
  const grouped = ref(true) // vue « À acheter » : groupée ou à plat
  const groupedKey = (id: string) => `grouped:${id}`
  function setGrouped(v: boolean) {
    grouped.value = v
    if (list.value) localStorage.setItem(groupedKey(list.value.id), v ? '1' : '0')
  }
  const query = ref('')
  const sections = computed(() => buildSections(groups.value, items.value, filter.value, query.value))
  const history = ref<HistoryEntry[]>([])
  async function loadHistory() {
    try { history.value = await repo.fetchSuggestions() } catch { /* suggestions facultatives */ }
  }
  function suggestionsFor(input: string): Suggestion[] {
    const present = items.value.filter((i) => !i.checked).map((i) => i.name)
    return suggest(input, history.value, CATALOG, present)
  }
  const flat = computed(() => filter.value === 'todo' && !grouped.value)
  const displaySections = computed(() => (flat.value ? flattenSections(sections.value) : sections.value))
  const taken = computed(() => (filter.value === 'todo' ? takenItems(items.value, query.value, groups.value) : []))
  const groupMatches = computed(() => matchGroups(groups.value, items.value, query.value))
  const hasItem = (name: string) => items.value.some((i) => normalize(i.name) === normalize(name))
  const groupName = (id: string | null) => groups.value.find((g) => g.id === id)?.name ?? null
  const allDone = computed(() => isAllDone(items.value))
  const stats = computed(() => counts(items.value))

  watch(items, (v) => { if (selected.value.length) selected.value = pruneIds(selected.value, v) }) // articles supprimés ailleurs

  async function load(id: string) {
    try {
      const d = await repo.fetchDetail(id)
      if (!d) { notFound.value = true; list.value = null; return }
      notFound.value = false
      filter.value = localStorage.getItem(filterKey(d.list.id)) === 'todo' ? 'todo' : 'all'
      grouped.value = localStorage.getItem(groupedKey(d.list.id)) !== '0'
      list.value = d.list; groups.value = d.groups; items.value = d.items; error.value = ''
    } catch (e) { error.value = (e as Error).message }
    finally { loading.value = false }
  }

  /** Remplace (ou ajoute) la ligne de même id ; la retire pour un DELETE. */
  function mergeRow<T extends { id: string; list_id: string }>(rows: T[], { type, row }: Change): T[] {
    if (type === 'DELETE') return rows.filter((r) => r.id !== row.id)
    if (row.list_id !== list.value?.id) return rows
    const next = row as unknown as T
    return rows.some((r) => r.id === next.id) ? rows.map((r) => (r.id === next.id ? next : r)) : [...rows, next]
  }
  /** Applique un événement temps réel. `false` : impossible localement, il faut recharger. */
  function applyChange(change: Change): boolean {
    if (loading.value || !list.value) return false
    const { table, row, type } = change
    if (table === 'items') items.value = mergeRow(items.value, change)
    else if (table === 'groups') groups.value = mergeRow(groups.value, change)
    else if (table === 'lists') { if (row.id === list.value.id) list.value = row as unknown as List }
    // membres : droits d'accès et noms viennent du serveur (les DELETE d'autres listes sont ignorés)
    else return type === 'DELETE' && row.list_id !== list.value.id
    return true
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
      history.value = [{ name: it.name, quantity: it.quantity }, ...history.value] // évite de recharger l'historique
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
  /** Coche (ou décoche si tous le sont déjà) la sélection, puis quitte le mode. */
  function checkSelected() {
    const ids = selected.value; const checked = !selectedAllChecked.value
    clearSelection(); return setChecked(ids, checked)
  }
  function removeSelected() {
    const ids = selected.value; clearSelection()
    if (!ids.length) return
    return optimistic(() => { items.value = items.value.filter((i) => !ids.includes(i.id)) }, () => repo.deleteItems(ids))
  }
  const uncheckAll = () => setChecked(items.value.filter((i) => i.checked).map((i) => i.id), false)
  async function rename(name: string) {
    if (!list.value || !name.trim()) return
    const old = list.value
    list.value = { ...old, name: name.trim() }
    try { await repo.renameList(old.id, name.trim()) } catch (e) { list.value = old; error.value = (e as Error).message }
  }

  async function addGroup(name: string): Promise<Group | null> {
    if (!list.value || !name.trim()) return null
    try {
      const g = await repo.addGroup(list.value.id, name.trim())
      if (!groups.value.some((x) => x.id === g.id)) groups.value = [...groups.value, g]
      return g
    } catch (e) { error.value = (e as Error).message; return null }
  }
  function renameGroup(id: string, name: string) {
    if (!name.trim()) return
    return optimistic(() => { groups.value = groups.value.map((g) => (g.id === id ? { ...g, name: name.trim() } : g)) },
      () => repo.renameGroup(id, name.trim()))
  }
  /** withItems=false : les articles repassent dans « Divers ». */
  function deleteGroup(id: string, withItems: boolean) {
    return optimistic(() => {
      groups.value = groups.value.filter((g) => g.id !== id)
      items.value = withItems ? items.value.filter((i) => i.group_id !== id)
        : items.value.map((i) => (i.group_id === id ? { ...i, group_id: null } : i))
    }, () => repo.deleteGroup(id, withItems))
  }
  function checkGroup(groupId: string | null, checked: boolean) {
    const inGroup = items.value.filter((i) => (i.group_id ?? null) === groupId && i.checked !== checked)
    return setChecked(inGroup.map((i) => i.id), checked)
  }

  function reset() { selected.value = []; query.value = ''; list.value = null; groups.value = []; items.value = []; loading.value = true; notFound.value = false; error.value = '' }
  return { list, groups, items, loading, notFound, error, sections, stats, filter, setFilter, allDone, grouped, setGrouped, flat, displaySections, taken, groupMatches, groupName, hasItem,
    query, applyChange, loadHistory, suggestionsFor, load, addGroup, renameGroup, deleteGroup, checkGroup, addItem, toggle, updateItem, removeItem, setChecked, uncheckAll, selected, selecting, selectedAllChecked, toggleSelect, startSelect, clearSelection, selectMany, checkSelected, removeSelected, rename, reset }
})
