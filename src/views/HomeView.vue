<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useLists } from '@/stores/lists'
import { useAuth } from '@/stores/auth'
import { useNetwork } from '@/stores/network'
import DropdownMenu from '@/components/DropdownMenu.vue'

const store = useLists(); const auth = useAuth()
const network = useNetwork()
const name = ref(''); const err = ref('')
const creating = ref(false)
const nameInput = ref<HTMLInputElement | null>(null)
async function openForm() { creating.value = true; await nextTick(); nameInput.value?.focus() }
function closeForm() { creating.value = false; name.value = '' }
/** Optimiste : le formulaire se ferme et la liste s'affiche aussitôt ; pas de navigation, un badge « Nouveau » apparaît une fois créée. */
function create() {
  const n = name.value.trim()
  if (!n || !auth.user) return
  err.value = ''; closeForm()
  store.create(n, auth.user.id).catch((e) => { err.value = (e as Error).message })
}
async function remove(id: string, n: string) {
  if (!confirm(`Supprimer la liste « ${n} » et tout son contenu ?`)) return
  try { await store.remove(id) } catch (e) { err.value = (e as Error).message }
}
const renamingId = ref<string | null>(null); const renameValue = ref('')
const renameInput = ref<HTMLInputElement[] | HTMLInputElement | null>(null)
async function startRename(id: string, current: string) {
  renamingId.value = id; renameValue.value = current
  await nextTick(); (Array.isArray(renameInput.value) ? renameInput.value[0] : renameInput.value)?.focus()
}
async function saveRename() {
  const id = renamingId.value; const n = renameValue.value.trim()
  renamingId.value = null
  if (!id || !n) return
  try { await store.rename(id, n) } catch (e) { err.value = (e as Error).message }
}
const onVisible = () => { if (document.visibilityState === 'visible') void store.load() }
onMounted(() => { store.watch(); document.addEventListener('visibilitychange', onVisible) })
onUnmounted(() => { store.stop(); document.removeEventListener('visibilitychange', onVisible) })
const offlineTitle = () => (network.online ? '' : 'Disponible en ligne')
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1>Mes listes</h1>
      <button v-if="!creating" class="primary" aria-label="Nouvelle liste" title="Nouvelle liste" :disabled="!network.online" data-testid="new-list-toggle" @click="openForm">＋</button>
    </div>
    <form v-if="creating" class="row" @submit.prevent="create" @keydown.esc="closeForm">
      <input ref="nameInput" v-model="name" placeholder="Nouvelle liste (ex. Courses de la semaine)" aria-label="Nom de la liste" data-testid="new-list-name" maxlength="100" />
      <button class="primary" :disabled="!network.online" :title="offlineTitle()" data-testid="create-list">Créer</button>
      <button type="button" data-testid="create-cancel" @click="closeForm">Annuler</button>
    </form>
    <p v-if="err || store.error" class="error" role="alert">{{ err || store.error }}</p>
    <p v-if="!store.loading && !store.lists.length" class="muted" data-testid="empty-lists">Aucune liste pour l'instant.</p>
    <ul class="cards">
      <li v-for="l in store.lists" :key="l.id" class="card" :class="{ pending: l.id.startsWith('tmp-') }" data-testid="list-card">
        <form v-if="renamingId === l.id" class="row grow" @submit.prevent="saveRename" @keydown.esc="renamingId = null">
          <input ref="renameInput" v-model="renameValue" aria-label="Nouveau nom de la liste" maxlength="100" data-testid="rename-input" />
          <button class="primary" data-testid="rename-save">OK</button>
        </form>
        <span v-else-if="l.id.startsWith('tmp-')" class="grow">
          <strong>{{ l.name }}</strong>
          <span class="muted"> · création…</span>
        </span>
        <RouterLink v-else :to="`/list/${l.id}`" class="grow">
          <strong>{{ l.name }}</strong>
          <span class="muted"> · {{ l.remaining }}/{{ l.total }} restant{{ l.remaining > 1 ? 's' : '' }}</span>
          <span v-if="store.fresh.includes(l.id)" class="badge new" data-testid="new-badge">Nouveau</span>
          <span v-if="l.members > 1" class="badge" data-testid="shared-badge">👥 partagée</span>
        </RouterLink>
        <DropdownMenu v-if="l.owner_id === auth.user?.id && !l.id.startsWith('tmp-') && renamingId !== l.id" :label="`Actions pour ${l.name}`" testid="list-menu">
          <button :disabled="!network.online" :title="offlineTitle()" data-testid="rename-list" @click="startRename(l.id, l.name)">✏️ Renommer</button>
          <button class="danger" :disabled="!network.online" :title="offlineTitle()" data-testid="delete-list" @click="remove(l.id, l.name)">🗑 Supprimer</button>
        </DropdownMenu>
      </li>
    </ul>
  </main>
</template>
