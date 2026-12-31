<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import SuggestInput from '@/components/SuggestInput.vue'
import { normalize, type Suggestion } from '@/lib/logic'
import { useDetail } from '@/stores/detail'

/** Tag « Groupe » qui devient un champ de recherche ou de création ; `v-model` = id du groupe cible ('' = Divers). */
const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [id: string]; done: [] /* un groupe vient d'être choisi ou créé */ }>()
const d = useDetail()
const DIVERS = 'Divers'
const editing = ref(false)
const query = ref('')
const input = ref<InstanceType<typeof SuggestInput> | null>(null)
const names = computed(() => [DIVERS, ...d.groups.map((g) => g.name)])
const suggestions = computed<Suggestion[]>(() => {
  const q = normalize(query.value)
  return names.value.filter((n) => !q || normalize(n).includes(q)).map((name) => ({ name, quantity: null }))
})
const createLabel = computed(() => {
  const n = query.value.trim()
  if (!n || names.value.some((x) => normalize(x) === normalize(n))) return null
  return `Créer le groupe « ${n} »`
})
async function edit() {
  query.value = ''; editing.value = true
  await nextTick(); input.value?.focus()
}
function select(id: string) {
  emit('update:modelValue', id); editing.value = false; emit('done')
}
const pick = (name: string) => select(d.groups.find((g) => g.name === name)?.id ?? '')
/** Crée le groupe saisi, puis le sélectionne comme cible des prochains articles. */
async function create() {
  const g = await d.addGroup(query.value)
  if (g) select(g.id)
}
// Entrée sans suggestion surlignée : nom exact → on le choisit ; sinon on crée (n'ajoute jamais l'article)
function onEnter(e: KeyboardEvent) {
  if (e.defaultPrevented) return // une suggestion surlignée vient d'être choisie
  e.preventDefault() // jamais d'envoi du formulaire d'article
  const exact = suggestions.value.find((s) => normalize(s.name) === normalize(query.value))
  if (exact) pick(exact.name)
  else if (createLabel.value) void create()
}
// le champ se referme quand le focus le quitte (les clics sur les suggestions ne le font pas : mousedown.prevent)
function onFocusOut(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) editing.value = false
}
</script>

<template>
  <div v-if="editing" class="group-search" @focusout="onFocusOut" @keydown.enter="onEnter" @keydown.esc.stop="editing = false">
    <SuggestInput ref="input" v-model="query" :suggestions="suggestions" :create-label="createLabel"
      placeholder="Chercher un groupe…" aria-label="Groupe de l'article à ajouter" testid="target-group"
      @pick="(s) => pick(s.name)" @create="create" />
  </div>
  <button v-else type="button" class="chip" aria-label="Modifier le groupe" data-testid="group-tag" @click="edit">
    <span class="chip-k">Groupe</span> {{ d.groupName(props.modelValue || null) || 'Divers' }}</button>
</template>
