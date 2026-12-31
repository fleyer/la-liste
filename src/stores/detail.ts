import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { repo } from '@/lib'
import { CATALOG } from '@/lib/catalog'
import { buildSections, counts, flattenSections, allSelectedChecked, isAllDone, matchGroups, normalize, pruneIds, suggest, takenItems, toggleId, type HistoryEntry, type Suggestion } from '@/lib/logic'
import type { Filter, Group, Item, List, ListDetail } from '@/lib/types'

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

  // liste, groupes et articles viennent uniquement du dépôt (spec 18) : les actions n'écrivent jamais ici
  let watched: string | null = null
  let off: (() => void) | null = null
  let version = 0 // nombre d'états reçus
  function show(d: ListDetail | null) {
    version++; loading.value = false
    if (!d) { notFound.value = true; list.value = null; return }
    notFound.value = false
    if (list.value?.id !== d.list.id) {
      filter.value = localStorage.getItem(filterKey(d.list.id)) === 'todo' ? 'todo' : 'all'
      grouped.value = localStorage.getItem(groupedKey(d.list.id)) !== '0'
    }
    list.value = d.list; groups.value = d.groups; items.value = d.items
  }
  function unwatch() { off?.(); off = null; watched = null }

  async function load(id: string) {
    if (watched !== id) { unwatch(); watched = id; off = repo.watchDetail(id, show) }
    const before = version
    try {
      const d = await repo.fetchDetail(id)
      if (watched !== id) return
      if (version === before) show(d) // sinon un état au moins aussi récent est déjà arrivé
      error.value = ''
    } catch (e) { if (watched === id) error.value = (e as Error).message }
    finally { if (watched === id) loading.value = false }
  }

  const run = async (call: () => Promise<unknown>) => {
    try { await call() } catch (e) { error.value = (e as Error).message }
  }

  async function addItem(name: string, quantity: string | null, groupId: string | null = null) {
    if (!list.value || !name.trim()) return
    try {
      const it = await repo.addItem(list.value.id, name.trim(), quantity?.trim() || null, groupId)
      history.value = [{ name: it.name, quantity: it.quantity }, ...history.value] // évite de recharger l'historique
    } catch (e) { error.value = (e as Error).message }
  }
  const toggle = (item: Item) => run(() => repo.updateItem(item.id, { checked: !item.checked }))
  const updateItem = (id: string, p: Partial<Pick<Item, 'name' | 'quantity' | 'group_id'>>) => run(() => repo.updateItem(id, p))
  const removeItem = (id: string) => run(() => repo.deleteItems([id]))
  function setChecked(ids: string[], checked: boolean) {
    if (!ids.length) return
    return run(() => repo.setChecked(ids, checked))
  }
  /** Coche (ou décoche si tous le sont déjà) la sélection, puis quitte le mode. */
  function checkSelected() {
    const ids = selected.value; const checked = !selectedAllChecked.value
    clearSelection(); return setChecked(ids, checked)
  }
  function removeSelected() {
    const ids = selected.value; clearSelection()
    if (!ids.length) return
    return run(() => repo.deleteItems(ids))
  }
  const uncheckAll = () => setChecked(items.value.filter((i) => i.checked).map((i) => i.id), false)
  async function rename(name: string) {
    if (!list.value || !name.trim()) return
    const id = list.value.id
    await run(() => repo.renameList(id, name.trim()))
  }

  async function addGroup(name: string): Promise<Group | null> {
    if (!list.value || !name.trim()) return null
    try { return await repo.addGroup(list.value.id, name.trim()) }
    catch (e) { error.value = (e as Error).message; return null }
  }
  function renameGroup(id: string, name: string) {
    if (!name.trim()) return
    return run(() => repo.renameGroup(id, name.trim()))
  }
  /** withItems=false : les articles repassent dans « Divers ». */
  const deleteGroup = (id: string, withItems: boolean) => run(() => repo.deleteGroup(id, withItems))
  function checkGroup(groupId: string | null, checked: boolean) {
    const inGroup = items.value.filter((i) => (i.group_id ?? null) === groupId && i.checked !== checked)
    return setChecked(inGroup.map((i) => i.id), checked)
  }

  function reset() { unwatch(); selected.value = []; query.value = ''; list.value = null; groups.value = []; items.value = []; loading.value = true; notFound.value = false; error.value = '' }
  return { list, groups, items, loading, notFound, error, sections, stats, filter, setFilter, allDone, grouped, setGrouped, flat, displaySections, taken, groupMatches, groupName, hasItem,
    query, loadHistory, suggestionsFor, load, addGroup, renameGroup, deleteGroup, checkGroup, addItem, toggle, updateItem, removeItem, setChecked, uncheckAll, selected, selecting, selectedAllChecked, toggleSelect, startSelect, clearSelection, selectMany, checkSelected, removeSelected, rename, reset }
})
