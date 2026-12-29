<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { repo } from '@/lib'
import { debounce } from '@/lib/debounce'
import type { Change } from '@/lib/types'
import { useDetail } from '@/stores/detail'
import { useNetwork } from '@/stores/network'
import DropdownMenu from '@/components/DropdownMenu.vue'
import ItemRow from '@/components/ItemRow.vue'
import SharePanel from '@/components/SharePanel.vue'
import SuggestInput from '@/components/SuggestInput.vue'
import type { Suggestion } from '@/lib/logic'

const props = defineProps<{ id: string }>()
const d = useDetail()
const network = useNetwork()
const qty = ref('')
const targetGroup = ref('') // groupe cible des articles créés via le champ ('' = Divers)
const nameInput = ref<InstanceType<typeof SuggestInput> | null>(null)
const isAll = computed(() => d.filter === 'all')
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
const renaming = ref(false); const title = ref('')
const groupName = ref('')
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
const onVisible = () => { if (document.visibilityState === 'visible') reload() }
onMounted(() => { start(); document.addEventListener('visibilitychange', onVisible) })
onUnmounted(() => { off?.(); document.removeEventListener('visibilitychange', onVisible); reload.cancel(); d.reset() })
watch(() => props.id, start)

function startRename() { title.value = d.list?.name ?? ''; renaming.value = true }
async function saveRename() { await d.rename(title.value); renaming.value = false }
const creatingGroup = ref(false)
const groupInput = ref<HTMLInputElement | null>(null)
async function openGroupForm() {
  creatingGroup.value = true
  await nextTick(); groupInput.value?.focus()
}
function closeGroupForm() { creatingGroup.value = false; groupName.value = '' }
/** Crée le groupe, puis le sélectionne comme cible des prochains articles. */
async function addGroup() {
  const g = await d.addGroup(groupName.value)
  if (g) { targetGroup.value = g.id; closeGroupForm(); nameInput.value?.focus() }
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
  <main class="page">
    <RouterLink to="/">← Listes</RouterLink>
    <p v-if="d.notFound" data-testid="not-found">Liste introuvable ou accès refusé.</p>
    <template v-else-if="d.list">
      <div class="title-row">
        <h1 v-if="!renaming" data-testid="list-title">{{ d.list.name }}</h1>
        <form v-else class="row grow" @submit.prevent="saveRename">
          <input v-model="title" aria-label="Nom de la liste" data-testid="rename-input" />
          <button class="primary" data-testid="rename-save">OK</button>
        </form>
        <button v-if="!renaming" aria-label="Partager la liste" :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" data-testid="open-share" @click="showShare = !showShare">👥</button>
        <DropdownMenu v-if="!renaming" label="Actions de la liste" testid="list-menu">
          <button :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" data-testid="rename" @click="startRename">✏️ Renommer</button>
        </DropdownMenu>
        <span class="muted stats" data-testid="stats">{{ d.stats.remaining }} à prendre sur {{ d.stats.total }}</span>
      </div>
      <SharePanel v-if="showShare" ref="share" :list="d.list" @close="showShare = false" @code-changed="(c) => d.list && (d.list = { ...d.list, invite_code: c })" />

      <div class="seg" role="group" aria-label="Affichage">
        <button :class="{ on: d.filter === 'all' }" :aria-pressed="d.filter === 'all'" data-testid="filter-all" @click="d.setFilter('all')">Tout</button>
        <button :class="{ on: d.filter === 'todo' }" :aria-pressed="d.filter === 'todo'" data-testid="filter-todo" @click="d.setFilter('todo')">À acheter</button>
      </div>

      <div v-if="d.filter === 'todo'" class="view-options">
        <button class="toggle-pill" :class="{ on: d.grouped }" role="switch" :aria-checked="d.grouped" data-testid="toggle-grouped"
          @click="d.setGrouped(!d.grouped)"><span class="dot" aria-hidden="true" />Grouper par recette</button>
      </div>

      <form class="omni" novalidate @submit.prevent="submit">
        <div class="row">
          <SuggestInput ref="nameInput" v-model="d.query" :suggestions="suggestions" :create-label="createLabel"
            :placeholder="isAll ? 'Rechercher ou ajouter…' : 'Rechercher un article…'"
            @pick="pickSuggestion" @create="submit" />
          <template v-if="isAll">
            <input v-model="qty" placeholder="Qté" aria-label="Quantité" class="qty-input" data-testid="add-qty" />
            <button class="primary" :disabled="!canCreate" data-testid="add-submit">Ajouter</button>
          </template>
        </div>
      </form>

      <div v-if="isAll" class="target">
        <label class="target-label">Groupe
          <select v-model="targetGroup" aria-label="Groupe de l'article à ajouter" data-testid="target-group">
            <option value="">Divers</option>
            <option v-for="g in d.groups" :key="g.id" :value="g.id">{{ g.name }}</option>
          </select>
        </label>
        <button v-if="!creatingGroup" aria-label="Nouveau groupe" title="Nouveau groupe / recette" data-testid="new-group-toggle"
          @click="openGroupForm">＋</button>
      </div>
      <form v-if="isAll && creatingGroup" class="row" @submit.prevent="addGroup" @keydown.esc="closeGroupForm">
        <input ref="groupInput" v-model="groupName" placeholder="Nom du nouveau groupe / recette…" aria-label="Nom du groupe" maxlength="100" data-testid="group-name" />
        <button class="primary" data-testid="group-add">Créer</button>
        <button type="button" data-testid="group-cancel" @click="closeGroupForm">Annuler</button>
      </form>

      <p v-if="d.error" class="error" role="alert" data-testid="error">{{ d.error }}</p>

      <p v-if="d.filter === 'todo' && d.allDone" class="done" data-testid="all-done">Tout est pris 🎉</p>

      <p v-if="d.query && !d.displaySections.length" class="muted" data-testid="no-match">Aucun article ne correspond.<template v-if="canCreate"> Entrée pour créer « {{ text }} ».</template></p>

      <section v-for="s in d.displaySections" :key="key(s.group)" class="group" data-testid="group">
        <header v-if="!d.flat" class="group-head">
          <button class="fold" :aria-label="collapsed[key(s.group)] ? 'Déplier' : 'Replier'" data-testid="group-fold"
            @click="collapsed[key(s.group)] = !collapsed[key(s.group)]">{{ collapsed[key(s.group)] ? '▸' : '▾' }}</button>
          <h2 data-testid="group-title">{{ s.group?.name ?? 'Divers' }}</h2>
          <span class="muted" data-testid="group-progress">{{ s.done }}/{{ s.total }}</span>
          <span class="grow" />
          <button v-if="d.filter === 'all'" :aria-label="`Ajouter dans ${s.group?.name ?? 'Divers'}`" data-testid="group-add-item"
            @click="addingIn = addingIn === key(s.group) ? null : key(s.group)">＋</button>
          <button v-if="s.total" :aria-label="s.done === s.total ? 'Tout décocher' : 'Tout cocher'" data-testid="group-check-all"
            @click="d.checkGroup(s.group?.id ?? null, s.done !== s.total)">{{ s.done === s.total ? '☐' : '☑' }}</button>
          <template v-if="s.group">
            <button aria-label="Renommer le groupe" data-testid="group-rename" @click="renameGroup(s.group.id, s.group.name)">✏️</button>
            <button class="danger" aria-label="Supprimer le groupe" data-testid="group-delete" @click="removeGroup(s.group.id, s.group.name)">🗑</button>
          </template>
        </header>
        <form v-if="d.filter === 'all' && addingIn === key(s.group)" class="row" @submit.prevent="addInGroup(s.group?.id ?? null)">
          <input v-model="inName" placeholder="Article…" aria-label="Article du groupe" data-testid="group-item-name" />
          <button class="primary" data-testid="group-item-submit">Ajouter</button>
        </form>
        <ul v-show="d.flat || !collapsed[key(s.group)]" class="items">
          <ItemRow v-for="i in s.items" :key="i.id" :item="i" :groups="d.groups" :group-label="d.flat ? d.groupName(i.group_id) : null"
            @toggle="d.toggle(i)" @save="(p) => d.updateItem(i.id, p)" @remove="d.removeItem(i.id)" />
        </ul>
      </section>

      <div class="row bulk" v-if="d.stats.total">
        <button data-testid="uncheck-all" @click="d.uncheckAll()">Décocher tout</button>
      </div>
    </template>
  </main>
</template>
