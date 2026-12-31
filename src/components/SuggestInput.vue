<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GroupMatch, Suggestion } from '@/lib/logic'

const props = defineProps<{
  modelValue: string
  suggestions: Suggestion[]
  groupActions?: GroupMatch[] // lignes « Tout cocher / décocher <groupe> » avant les suggestions (spec 17)
  createLabel?: string | null // si défini : dernière ligne « Créer … »
  placeholder?: string
  ariaLabel?: string
  testid?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string]; pick: [s: Suggestion]; create: []; group: [m: GroupMatch] }>()

type Option = { kind: 'suggest'; s: Suggestion } | { kind: 'create'; label: string } | { kind: 'group'; m: GroupMatch }
const groupName = (m: GroupMatch) => m.group?.name ?? 'Divers'
const groupVerb = (m: GroupMatch) => (m.done === m.total ? 'Tout décocher' : 'Tout cocher')
const options = computed<Option[]>(() => [
  ...(props.groupActions ?? []).map((m): Option => ({ kind: 'group', m })),
  ...props.suggestions.map((s): Option => ({ kind: 'suggest', s })),
  ...(props.createLabel ? [{ kind: 'create', label: props.createLabel } as Option] : []),
])

const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
const uid = Math.random().toString(36).slice(2, 8)
const open = computed(() => focused.value && !dismissed.value && options.value.length > 0)

watch(options, () => { active.value = -1 })

function onInput(e: Event) {
  dismissed.value = false
  emit('update:modelValue', (e.target as HTMLInputElement).value)
}
function choose(o: Option) {
  if (o.kind === 'suggest') emit('pick', o.s)
  else if (o.kind === 'group') emit('group', o.m)
  else emit('create')
  dismissed.value = true; active.value = -1
  input.value?.focus()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { dismissed.value = true; active.value = -1; return }
  const n = options.value.length
  if (!open.value) {
    if (e.key === 'ArrowDown' && n) { dismissed.value = false; active.value = 0; e.preventDefault() }
    return
  }
  if (e.key === 'ArrowDown') { active.value = (active.value + 1) % n; e.preventDefault() }
  else if (e.key === 'ArrowUp') { active.value = (active.value - 1 + n) % n; e.preventDefault() }
  else if (e.key === 'Enter' && active.value >= 0) { e.preventDefault(); choose(options.value[active.value]) }
}
defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="suggest">
    <input ref="input" :value="modelValue" :placeholder="placeholder" :aria-label="ariaLabel ?? 'Rechercher ou ajouter un article'"
      type="search" autocomplete="off" enterkeyhint="done"
      role="combobox" aria-autocomplete="list" :aria-expanded="open" :aria-controls="`sg-${uid}`"
      :aria-activedescendant="active >= 0 ? `sg-${uid}-${active}` : undefined" :data-testid="testid ?? 'omni'"
      @input="onInput" @keydown="onKey" @focus="focused = true" @blur="focused = false" />
    <ul v-if="open" :id="`sg-${uid}`" class="suggest-list" role="listbox" data-testid="suggestions">
      <li v-for="(o, i) in options" :id="`sg-${uid}-${i}`" :key="o.kind === 'suggest' ? o.s.name : o.kind === 'group' ? `g-${o.m.group?.id ?? 'none'}` : 'create'" role="option"
        :aria-selected="i === active" :class="{ on: i === active, create: o.kind === 'create' }"
        :data-testid="o.kind === 'create' ? 'create-option' : o.kind === 'group' ? 'group-check-option' : 'suggestion'"
        :aria-label="o.kind === 'group' ? `${groupVerb(o.m)} le groupe ${groupName(o.m)}` : undefined" @mousedown.prevent="choose(o)">
        <template v-if="o.kind === 'suggest'"><span>{{ o.s.name }}</span><span v-if="o.s.quantity" class="muted">{{ o.s.quantity }}</span></template>
        <template v-else-if="o.kind === 'group'"><span>{{ o.m.done === o.m.total ? '☐' : '☑' }} {{ groupVerb(o.m) }} « {{ groupName(o.m) }} »</span><span class="muted">{{ o.m.done }}/{{ o.m.total }}</span></template>
        <span v-else>＋ {{ o.label }}</span>
      </li>
    </ul>
  </div>
</template>
