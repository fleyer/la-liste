<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLists } from '@/stores/lists'
import { useAuth } from '@/stores/auth'
import { useNetwork } from '@/stores/network'

const store = useLists(); const auth = useAuth(); const router = useRouter()
const network = useNetwork()
const name = ref(''); const err = ref('')

async function create() {
  if (!name.value.trim()) return
  try { const l = await store.create(name.value); name.value = ''; await router.push(`/list/${l.id}`) }
  catch (e) { err.value = (e as Error).message }
}
async function remove(id: string, n: string) {
  if (!confirm(`Supprimer la liste « ${n} » et tout son contenu ?`)) return
  try { await store.remove(id) } catch (e) { err.value = (e as Error).message }
}
const onVisible = () => { if (document.visibilityState === 'visible') void store.load() }
onMounted(() => { store.watch(); document.addEventListener('visibilitychange', onVisible) })
onUnmounted(() => { store.stop(); document.removeEventListener('visibilitychange', onVisible) })
</script>

<template>
  <main class="page">
    <h1>Mes listes</h1>
    <form class="row" @submit.prevent="create">
      <input v-model="name" placeholder="Nouvelle liste (ex. Courses de la semaine)" aria-label="Nom de la liste" data-testid="new-list-name" maxlength="100" />
      <button class="primary" :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" data-testid="create-list">Créer</button>
    </form>
    <p v-if="err || store.error" class="error" role="alert">{{ err || store.error }}</p>
    <p v-if="!store.loading && !store.lists.length" class="muted" data-testid="empty-lists">Aucune liste pour l'instant.</p>
    <ul class="cards">
      <li v-for="l in store.lists" :key="l.id" class="card" data-testid="list-card">
        <RouterLink :to="`/list/${l.id}`" class="grow">
          <strong>{{ l.name }}</strong>
          <span class="muted"> · {{ l.remaining }}/{{ l.total }} restant{{ l.remaining > 1 ? 's' : '' }}</span>
          <span v-if="l.members > 1" class="badge" data-testid="shared-badge">👥 partagée</span>
        </RouterLink>
        <button v-if="l.owner_id === auth.user?.id" class="danger" :disabled="!network.online" :title="network.online ? '' : 'Disponible en ligne'" :aria-label="`Supprimer ${l.name}`" data-testid="delete-list" @click="remove(l.id, l.name)">🗑</button>
      </li>
    </ul>
  </main>
</template>
