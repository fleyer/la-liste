<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { repo } from '@/lib'
import { useDetail } from '@/stores/detail'
import ItemRow from '@/components/ItemRow.vue'

const props = defineProps<{ id: string }>()
const d = useDetail()
const name = ref(''); const qty = ref('')
const nameInput = ref<HTMLInputElement | null>(null)
const renaming = ref(false); const title = ref('')

let off: (() => void) | null = null
function start() {
  off?.(); d.reset(); void d.load(props.id)
  off = repo.subscribe(props.id, () => void d.load(props.id))
}
const onFocus = () => void d.load(props.id)
onMounted(() => { start(); window.addEventListener('focus', onFocus) })
onUnmounted(() => { off?.(); window.removeEventListener('focus', onFocus); d.reset() })
watch(() => props.id, start)

async function add() {
  await d.addItem(name.value, qty.value)
  name.value = ''; qty.value = ''; nameInput.value?.focus()
}
function startRename() { title.value = d.list?.name ?? ''; renaming.value = true }
async function saveRename() { await d.rename(title.value); renaming.value = false }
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
        <button v-if="!renaming" aria-label="Renommer la liste" data-testid="rename" @click="startRename">✏️</button>
      </div>
      <p class="muted" data-testid="stats">{{ d.stats.remaining }} à prendre sur {{ d.stats.total }}</p>

      <form class="row" @submit.prevent="add">
        <input ref="nameInput" v-model="name" placeholder="Ajouter un article…" aria-label="Article" data-testid="add-name" />
        <input v-model="qty" placeholder="Qté" aria-label="Quantité" class="qty-input" data-testid="add-qty" />
        <button class="primary" data-testid="add-submit">Ajouter</button>
      </form>
      <p v-if="d.error" class="error" role="alert" data-testid="error">{{ d.error }}</p>

      <section v-for="s in d.sections" :key="s.group?.id ?? 'none'">
        <ul class="items">
          <ItemRow v-for="i in s.items" :key="i.id" :item="i"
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
