<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { repo } from '@/lib'
import { useDetail } from '@/stores/detail'
import ItemRow from '@/components/ItemRow.vue'
import SharePanel from '@/components/SharePanel.vue'
import SuggestInput from '@/components/SuggestInput.vue'
import type { Suggestion } from '@/lib/logic'

const props = defineProps<{ id: string }>()
const d = useDetail()
const name = ref(''); const qty = ref('')
const nameInput = ref<InstanceType<typeof SuggestInput> | null>(null)
const suggestions = computed(() => d.suggestionsFor(name.value))
function pickSuggestion(s: Suggestion) { name.value = s.name; if (!qty.value && s.quantity) qty.value = s.quantity }
const renaming = ref(false); const title = ref('')
const groupName = ref('')
const showShare = ref(false)
const share = ref<InstanceType<typeof SharePanel> | null>(null)
const collapsed = ref<Record<string, boolean>>({})
const addingIn = ref<string | null>(null) // id du groupe (ou 'none') dont le formulaire d'ajout est ouvert
const inName = ref('')
const key = (g: { id: string } | null) => g?.id ?? 'none'

let off: (() => void) | null = null
function start() {
  off?.(); d.reset(); void d.load(props.id); void d.loadHistory()
  off = repo.subscribe(props.id, () => { void d.load(props.id); void share.value?.loadMembers() })
}
const onFocus = () => void d.load(props.id)
onMounted(() => { start(); window.addEventListener('focus', onFocus) })
onUnmounted(() => { off?.(); window.removeEventListener('focus', onFocus); d.reset() })
watch(() => props.id, start)

async function add() {
  await d.addItem(name.value, qty.value)
  name.value = ''; qty.value = ''; nameInput.value?.focus()
  void d.loadHistory()
}
function startRename() { title.value = d.list?.name ?? ''; renaming.value = true }
async function saveRename() { await d.rename(title.value); renaming.value = false }
async function addGroup() { await d.addGroup(groupName.value); groupName.value = '' }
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
function purge() {
  if (confirm('Supprimer tous les articles cochés ?')) void d.removeChecked()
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
        <button v-if="!renaming" aria-label="Partager la liste" data-testid="open-share" @click="showShare = !showShare">👥</button>
        <button v-if="!renaming" aria-label="Renommer la liste" data-testid="rename" @click="startRename">✏️</button>
        <span class="muted stats" data-testid="stats">{{ d.stats.remaining }} à prendre sur {{ d.stats.total }}</span>
      </div>
      <SharePanel v-if="showShare" ref="share" :list="d.list" @code-changed="(c) => d.list && (d.list = { ...d.list, invite_code: c })" />

      <div class="seg" role="group" aria-label="Affichage">
        <button :class="{ on: d.filter === 'all' }" :aria-pressed="d.filter === 'all'" data-testid="filter-all" @click="d.setFilter('all')">Tout</button>
        <button :class="{ on: d.filter === 'todo' }" :aria-pressed="d.filter === 'todo'" data-testid="filter-todo" @click="d.setFilter('todo')">À acheter</button>
      </div>

      <div v-if="d.filter === 'todo'" class="view-options">
        <button class="toggle-pill" :class="{ on: d.grouped }" role="switch" :aria-checked="d.grouped" data-testid="toggle-grouped"
          @click="d.setGrouped(!d.grouped)"><span class="dot" aria-hidden="true" />Grouper par recette</button>
      </div>

      <input v-model="d.query" type="search" class="search" placeholder="🔍 Rechercher un article…" aria-label="Rechercher un article" data-testid="search" />

      <form v-if="d.filter === 'all'" class="row" @submit.prevent="add">
        <SuggestInput ref="nameInput" v-model="name" :suggestions="suggestions" placeholder="Ajouter un article…" @pick="pickSuggestion" />
        <input v-model="qty" placeholder="Qté" aria-label="Quantité" class="qty-input" data-testid="add-qty" />
        <button class="primary" data-testid="add-submit">Ajouter</button>
      </form>
      <p v-if="d.error" class="error" role="alert" data-testid="error">{{ d.error }}</p>

      <form v-if="d.filter === 'all'" class="row" @submit.prevent="addGroup">
        <input v-model="groupName" placeholder="Nouveau groupe / recette…" aria-label="Nom du groupe" data-testid="group-name" />
        <button data-testid="group-add">Créer le groupe</button>
      </form>

      <p v-if="d.filter === 'todo' && d.allDone" class="done" data-testid="all-done">Tout est pris 🎉</p>

      <p v-if="d.query && !d.displaySections.length" class="muted" data-testid="no-match">Aucun article ne correspond.</p>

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
        <button class="danger" data-testid="remove-checked" @click="purge">Supprimer les cochés</button>
      </div>
    </template>
  </main>
</template>
