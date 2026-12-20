<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Suggestion } from '@/lib/logic'

const props = defineProps<{ modelValue: string; suggestions: Suggestion[]; placeholder?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string]; pick: [s: Suggestion] }>()
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
const uid = Math.random().toString(36).slice(2, 8)
const open = computed(() => focused.value && !dismissed.value && props.suggestions.length > 0)

watch(() => props.suggestions, () => { active.value = -1 })

function onInput(e: Event) {
  dismissed.value = false
  emit('update:modelValue', (e.target as HTMLInputElement).value)
}
function pick(s: Suggestion) {
  emit('pick', s); dismissed.value = true; active.value = -1
  input.value?.focus()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { dismissed.value = true; active.value = -1; return }
  if (!open.value) {
    if (e.key === 'ArrowDown' && props.suggestions.length) { dismissed.value = false; active.value = 0; e.preventDefault() }
    return
  }
  const n = props.suggestions.length
  if (e.key === 'ArrowDown') { active.value = (active.value + 1) % n; e.preventDefault() }
  else if (e.key === 'ArrowUp') { active.value = (active.value - 1 + n) % n; e.preventDefault() }
  else if (e.key === 'Enter' && active.value >= 0) { e.preventDefault(); pick(props.suggestions[active.value]) }
}
defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="suggest">
    <input ref="input" :value="modelValue" :placeholder="placeholder" aria-label="Article" autocomplete="off"
      role="combobox" aria-autocomplete="list" :aria-expanded="open" :aria-controls="`sg-${uid}`"
      :aria-activedescendant="active >= 0 ? `sg-${uid}-${active}` : undefined" data-testid="add-name"
      @input="onInput" @keydown="onKey" @focus="focused = true" @blur="focused = false" />
    <ul v-if="open" :id="`sg-${uid}`" class="suggest-list" role="listbox" data-testid="suggestions">
      <li v-for="(s, i) in suggestions" :id="`sg-${uid}-${i}`" :key="s.name" role="option" :aria-selected="i === active"
        :class="{ on: i === active }" data-testid="suggestion" @mousedown.prevent="pick(s)">
        <span>{{ s.name }}</span><span v-if="s.quantity" class="muted">{{ s.quantity }}</span>
      </li>
    </ul>
  </div>
</template>
