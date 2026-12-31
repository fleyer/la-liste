<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { repo } from '@/lib'
import { debounce } from '@/lib/debounce'
import type { Change } from '@/lib/types'
import { useDetail } from '@/stores/detail'
import { useNetwork } from '@/stores/network'
import DropdownMenu from '@/components/DropdownMenu.vue'
import ItemRow from '@/components/ItemRow.vue'
import SharePanel from '@/components/SharePanel.vue'
import SuggestInput from '@/components/SuggestInput.vue'
import { normalize, type Suggestion } from '@/lib/logic'

const props = defineProps<{ id: string }>()
const d = useDetail()
const network = useNetwork()
const qty = ref('')
const targetGroup = ref('') // groupe cible des articles créés via le champ ('' = Divers)
const nameInput = ref<InstanceType<typeof SuggestInput> | null>(null)
const isAll = computed(() => d.filter === 'all')
const takenOpen = ref(true)
const text = computed(() => d.query.trim())
const target = computed(() => (d.groups.some((g) => g.id === targetGroup.value) ? targetGroup.value : ''))
const suggestions = computed(() => (isAll.value ? d.suggestionsFor(d.query) : []))
const canCreate = computed(() => isAll.value && !!text.value && !d.hasItem(text.value))
const createLabel = computed(() => {
  if (!canCreate.value) return null
  const g = d.groupName(target.value || null)
  return `Créer « ${text.value} »${g ? ` dans ${g}` : ''}`
})
async function createItem(name: string, quantity: string) {
  await d.addItem(name, quantity, target.value || null)
  d.query = ''; qty.value = ''; nameInput.value?.focus()
}
const pickSuggestion = (s: Suggestion) => createItem(s.name, qty.value || s.quantity || '')
const submit = () => { if (canCreate.value) void createItem(text.value, qty.value) }
// ＋ ouvre la ligne d'options (quantité, groupe) ; une fois ouverte, il devient ✓ et ajoute l'article
const showOpts = ref(false); const editingQty = ref(false); const editingGroup = ref(false)
const qtyInput = ref<HTMLInputElement | null>(null)
// « ＋ Créer … » : ouvre le formulaire complet (tags quantité / groupe) au lieu d'ajouter tout de suite
function openCreateForm() { showOpts.value = true }
function onPlus() { if (!showOpts.value) showOpts.value = true; else submit() }
async function editQty() { editingQty.value = true; await nextTick(); qtyInput.value?.focus() }
const renaming = ref(false); const title = ref('')
const showShare = ref(false)
const share = ref<InstanceType<typeof SharePanel> | null>(null)
const collapsed = ref<Record<string, boolean>>({})
const addingIn = ref<string | null>(null) // id du groupe (ou 'none') dont le formulaire d'ajout est ouvert
const inName = ref('')
const key = (g: { id: string } | null) => g?.id ?? 'none'

let off: (() => void) | null = null
// temps réel et retour de visibilité partagent le même regroupement : un seul rechargement s'ils coïncident
const reload = debounce(() => { void d.load(props.id); void share.value?.loadMembers() })
// une ligne modifiée est fusionnée dans le store ; sinon rechargement complet
const onChange = (change?: Change) => { if (!change || !d.applyChange(change)) reload() }
function start() {
  off?.(); reload.cancel(); d.reset(); void d.load(props.id); void d.loadHistory()
  off = repo.subscribe(props.id, onChange)
}
// filet de sécurité : au retour sur l'onglet (pas au simple focus, qui se déclenche dès qu'on revient des outils de développement)
const groupAllSelected = (s: { items: { id: string }[] }) => s.items.length > 0 && s.items.every((i) => d.selected.includes(i.id))
function deleteSelected() {
  const n = d.selected.length
  if (n > 1 && !confirm(`Supprimer ${n} articles ?`)) return
  void d.removeSelected()
}
// bouton retour (spec 15) : le mode sélection occupe une entrée d'historique (?sel=1) ; « retour » la quitte au lieu de quitter la page
const route = useRoute(); const router = useRouter()
watch(() => d.selecting, (on) => {
  if (on && !route.query.sel) void router.push({ query: { ...route.query, sel: '1' } })
  else if (!on && route.query.sel) router.back() // sortie par ✕, Échap, action… : on retire l'entrée ajoutée
})
watch(() => route.query.sel, (v) => { if (!v && d.selecting) d.clearSelection() }) // retour du navigateur
const onKeyEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && d.selecting) d.clearSelection() }
const onVisible = () => { if (document.visibilityState === 'visible') reload() }
onMounted(() => { if (route.query.sel) void router.replace({ query: {} }); start(); document.addEventListener('visibilitychange', onVisible); document.addEventListener('keydown', onKeyEsc) })
onUnmounted(() => { off?.(); document.removeEventListener('visibilitychange', onVisible); document.removeEventListener('keydown', onKeyEsc); reload.cancel(); d.reset() })
watch(() => props.id, start)

function startRename() { title.value = d.list?.name ?? ''; renaming.value = true }
async function saveRename() { await d.rename(title.value); renaming.value = false }
const groupInput = ref<InstanceType<typeof SuggestInput> | null>(null)
const groupQuery = ref('')
const DIVERS = 'Divers'
const groupSuggestions = computed<Suggestion[]>(() => {
  const q = normalize(groupQuery.value)
  return [DIVERS, ...d.groups.map((g) => g.name)].filter((n) => !q || normalize(n).includes(q)).map((name) => ({ name, quantity: null }))
})
const groupCreateLabel = computed(() => {
  const n = groupQuery.value.trim()
  if (!n || [DIVERS, ...d.groups.map((g) => g.name)].some((x) => normalize(x) === normalize(n))) return null
  return `Créer le groupe « ${n} »`
})
async function editGroup() {
  groupQuery.value = ''; editingGroup.value = true
  await nextTick(); groupInput.value?.focus()
}
function pickGroup(name: string) {
  targetGroup.value = d.groups.find((g) => g.name === name)?.id ?? ''
  editingGroup.value = false; nameInput.value?.focus()
}
/** Crée le groupe saisi, puis le sélectionne comme cible des prochains articles. */
async function createGroupFromQuery() {
  const g = await d.addGroup(groupQuery.value)
  if (g) { targetGroup.value = g.id; editingGroup.value = false; nameInput.value?.focus() }
}
// Entrée sans suggestion surlignée : nom exact → on le choisit ; sinon on crée (n'ajoute jamais l'article)
function onGroupEnter(e: KeyboardEvent) {
  if (e.defaultPrevented) return // une suggestion surlignée vient d'être choisie
  e.preventDefault() // jamais d'envoi du formulaire d'article
  const exact = groupSuggestions.value.find((s) => normalize(s.name) === normalize(groupQuery.value))
  if (exact) pickGroup(exact.name)
  else if (groupCreateLabel.value) void createGroupFromQuery()
}
// le champ se referme quand le focus le quitte (les clics sur les suggestions ne le font pas : mousedown.prevent)
function onGroupFocusOut(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) editingGroup.value = false
}
async function addInGroup(groupId: string | null) {
  await d.addItem(inName.value, null, groupId); inName.value = ''
}
function renameGroup(id: string, current: string) {
  const n = prompt('Nouveau nom du groupe', current)
  if (n) void d.renameGroup(id, n)
}
function removeGroup(id: string, n: string) {
  if (!confirm(`Supprimer le groupe « ${n} » ?`)) return
  const withItems = confirm('Supprimer aussi ses articles ?\nOK = oui, Annuler = les garder dans « Divers »')
  void d.deleteGroup(id, withItems)
}
</script>

<template>
  <main class="page" :class="{ 'has-selection-bar': d.selecting }">
    <RouterLink v-if="d.notFound || !d.list" to="/">← Listes</RouterLink>
    <p v-if="d.notFound" data-testid="not-found">Liste introuvable ou accès refusé.</p>
    <template v-else-if="d.list">
      <div class="title-row">
        <RouterLink to="/" class="back">← Listes</RouterLink>
        <span class="crumb-sep muted" aria-hidden="true">/</span>
        <h1 v-if="!renaming" data-testid="list-title">{{ d.list.name }}</h1>
        <form v-else class="row grow" @submit.prevent="saveRename">
          <input v-model="title" aria-label="Nom de la liste" data-testid="rename-input" />
          <button class="primary" data-testid="rename-save">OK</button>
        </form>
        <DropdownMenu v-if="!renaming && isAll" class="title-menu" label="Actions de la liste" testid="list-menu">
          <button :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" data-testid="open-share" @click="showShare = !showShare">👥 Partager</button>
          <button :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" data-testid="rename" @click="startRename">✏️ Renommer</button>
        </DropdownMenu>
      </div>
      <SharePanel v-if="showShare" ref="share" :list="d.list" @close="showShare = false" @code-changed="(c) => d.list && (d.list = { ...d.list, invite_code: c })" />

      <div class="filter-row">
      <div class="seg" role="group" aria-label="Affichage">
        <button :class="{ on: d.filter === 'all' }" :aria-pressed="d.filter === 'all'" data-testid="filter-all" @click="d.setFilter('all')">Tout</button>
        <button :class="{ on: d.filter === 'todo' }" :aria-pressed="d.filter === 'todo'" data-testid="filter-todo" @click="d.setFilter('todo')">À acheter</button>
      </div>
      <span class="muted stats" data-testid="stats">{{ d.stats.remaining }} à prendre sur {{ d.stats.total }}</span>
      </div>

      <div v-if="d.filter === 'todo'" class="view-options">
        <button class="toggle-pill" :class="{ on: d.grouped }" role="switch" :aria-checked="d.grouped" data-testid="toggle-grouped"
          @click="d.setGrouped(!d.grouped)"><span class="dot" aria-hidden="true" />Grouper par recette</button>
      </div>

      <form class="omni" novalidate @submit.prevent="submit">
        <div class="row">
          <SuggestInput ref="nameInput" v-model="d.query" :suggestions="suggestions" :create-label="createLabel"
            :group-actions="d.selecting ? [] : d.groupMatches" :placeholder="isAll ? 'Rechercher ou ajouter…' : 'Rechercher un article…'"
            @pick="pickSuggestion" @create="openCreateForm" @group="(m) => d.checkGroup(m.group?.id ?? null, m.done !== m.total)" />
          <button v-if="isAll" type="button" class="primary icon-add" :aria-label="showOpts ? 'Ajouter' : 'Ajouter (quantité, groupe)'"
            :disabled="showOpts && !canCreate" data-testid="add-submit" @click="onPlus">{{ showOpts ? '✓' : '＋' }}</button>
        </div>
        <div v-if="isAll && showOpts" class="add-options" data-testid="add-options">
          <input v-if="editingQty" ref="qtyInput" v-model="qty" aria-label="Quantité" placeholder="Qté" class="tag-input" data-testid="add-qty"
            @keydown.enter.prevent="editingQty = false" @keydown.esc.stop="editingQty = false" @blur="editingQty = false" />
          <button v-else type="button" class="chip" :class="{ empty: !qty }" aria-label="Modifier la quantité" data-testid="qty-tag" @click="editQty">
            <span class="chip-k">Qté</span> {{ qty || '—' }}</button>
          <div v-if="editingGroup" class="group-search" @focusout="onGroupFocusOut" @keydown.enter="onGroupEnter" @keydown.esc.stop="editingGroup = false">
            <SuggestInput ref="groupInput" v-model="groupQuery" :suggestions="groupSuggestions" :create-label="groupCreateLabel"
              placeholder="Chercher un groupe…" aria-label="Groupe de l'article à ajouter" testid="target-group"
              @pick="(s) => pickGroup(s.name)" @create="createGroupFromQuery" />
          </div>
          <button v-else type="button" class="chip" aria-label="Modifier le groupe" data-testid="group-tag" @click="editGroup">
            <span class="chip-k">Groupe</span> {{ d.groupName(target || null) || 'Divers' }}</button>
          <span class="grow" />
          <button type="button" aria-label="Fermer les options" data-testid="add-options-close" @click="showOpts = false">✕</button>
        </div>
      </form>

      <p v-if="d.error" class="error" role="alert" data-testid="error">{{ d.error }}</p>

      <p v-if="d.filter === 'todo' && d.allDone" class="done" data-testid="all-done">Tout est pris 🎉</p>

      <p v-if="d.query && !d.displaySections.length && !d.taken.length" class="muted" data-testid="no-match">Aucun article ne correspond.<template v-if="canCreate"> Entrée pour créer « {{ text }} ».</template></p>

      <section v-for="s in d.displaySections" :key="key(s.group)" class="group" data-testid="group">
        <header v-if="!d.flat" class="group-head">
          <button class="fold" :aria-label="collapsed[key(s.group)] ? 'Déplier' : 'Replier'" data-testid="group-fold"
            @click="collapsed[key(s.group)] = !collapsed[key(s.group)]">{{ collapsed[key(s.group)] ? '▸' : '▾' }}</button>
          <h2 data-testid="group-title">{{ s.group?.name ?? 'Divers' }}</h2>
          <span class="muted" data-testid="group-progress">{{ s.done }}/{{ s.total }}</span>
          <span class="grow" />
          <button v-if="d.filter === 'all'" :aria-label="`Ajouter dans ${s.group?.name ?? 'Divers'}`" data-testid="group-add-item"
            @click="addingIn = addingIn === key(s.group) ? null : key(s.group)">＋</button>
          <button v-if="s.total && d.selecting" :aria-label="groupAllSelected(s) ? 'Désélectionner le groupe' : 'Sélectionner le groupe'" data-testid="group-select-all"
            @click="d.selectMany(s.items.map((i) => i.id), !groupAllSelected(s))">{{ groupAllSelected(s) ? '◉' : '○' }}</button>
          <button v-else-if="s.total" :aria-label="s.done === s.total ? 'Tout décocher' : 'Tout cocher'" data-testid="group-check-all"
            @click="d.checkGroup(s.group?.id ?? null, s.done !== s.total)">{{ s.done === s.total ? '☐' : '☑' }}</button>
          <DropdownMenu v-if="s.group && isAll" :label="`Actions du groupe ${s.group.name}`" testid="group-menu">
            <button data-testid="group-rename" @click="renameGroup(s.group.id, s.group.name)">✏️ Renommer</button>
            <button class="danger" data-testid="group-delete" @click="removeGroup(s.group.id, s.group.name)">🗑 Supprimer</button>
          </DropdownMenu>
        </header>
        <form v-if="d.filter === 'all' && addingIn === key(s.group)" class="row" @submit.prevent="addInGroup(s.group?.id ?? null)">
          <input v-model="inName" placeholder="Article…" aria-label="Article du groupe" data-testid="group-item-name" />
          <button class="primary" data-testid="group-item-submit">Ajouter</button>
        </form>
        <ul v-show="d.flat || !collapsed[key(s.group)]" class="items">
          <ItemRow v-for="i in s.items" :key="i.id" :item="i" :groups="d.groups" :group-label="d.flat ? d.groupName(i.group_id) : null"
            :selecting="d.selecting" :readonly="!isAll" :selected="d.selected.includes(i.id)" @select="d.startSelect(i.id)" @pick="d.toggleSelect(i.id)"
            @toggle="d.toggle(i)" @save="(p) => d.updateItem(i.id, p)" @remove="d.removeItem(i.id)" />
        </ul>
      </section>

      <section v-if="d.taken.length" class="group taken" data-testid="taken">
        <header class="group-head">
          <button class="fold" :aria-label="takenOpen ? 'Replier les articles pris' : 'Déplier les articles pris'" data-testid="taken-fold"
            @click="takenOpen = !takenOpen">{{ takenOpen ? '▾' : '▸' }}</button>
          <h2 data-testid="taken-title">Pris ({{ d.taken.length }})</h2>
          <span class="grow" />
          <button data-testid="uncheck-all" @click="d.uncheckAll()">Tout décocher</button>
        </header>
        <ul v-show="takenOpen" class="items">
          <ItemRow v-for="i in d.taken" :key="i.id" :item="i" :groups="d.groups" :group-label="d.groupName(i.group_id) ?? 'Divers'" readonly
            :selecting="d.selecting" :selected="d.selected.includes(i.id)" @select="d.startSelect(i.id)" @pick="d.toggleSelect(i.id)"
            @toggle="d.toggle(i)" />
        </ul>
      </section>

      <div v-if="d.selecting" class="selection-bar" role="toolbar" aria-label="Actions sur la sélection" data-testid="selection-bar">
        <button aria-label="Annuler la sélection" data-testid="selection-cancel" @click="d.clearSelection()">✕</button>
        <span class="grow" aria-live="polite" data-testid="selection-count">{{ d.selected.length }} sélectionné{{ d.selected.length > 1 ? 's' : '' }}</span>
        <button data-testid="selection-check" @click="d.checkSelected()">{{ d.selectedAllChecked ? '☐ Décocher' : '☑ Cocher' }}</button>
        <button v-if="isAll" class="danger" data-testid="selection-delete" @click="deleteSelected">🗑 Supprimer</button>
      </div>

      <div class="row bulk" v-if="isAll && d.stats.total">
        <button data-testid="uncheck-all" @click="d.uncheckAll()">Décocher tout</button>
      </div>
    </template>
  </main>
</template>
