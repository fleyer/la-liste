<script setup lang="ts">
import { ref } from 'vue'
import type { Item } from '@/lib/types'

const props = defineProps<{ item: Item }>()
const emit = defineEmits<{
  toggle: []
  save: [patch: { name: string; quantity: string | null }]
  remove: []
}>()
const editing = ref(false)
const name = ref(''); const qty = ref('')
function edit() { name.value = props.item.name; qty.value = props.item.quantity ?? ''; editing.value = true }
function save() {
  if (name.value.trim()) emit('save', { name: name.value.trim(), quantity: qty.value.trim() || null })
  editing.value = false
}
</script>

<template>
  <li class="item" :class="{ checked: item.checked }" data-testid="item">
    <template v-if="!editing">
      <label class="grow">
        <input type="checkbox" :checked="item.checked" data-testid="item-check" @change="emit('toggle')" />
        <span class="name" data-testid="item-name">{{ item.name }}</span>
        <span v-if="item.quantity" class="qty muted">{{ item.quantity }}</span>
      </label>
      <button :aria-label="`Modifier ${item.name}`" data-testid="item-edit" @click="edit">✏️</button>
      <button :aria-label="`Supprimer ${item.name}`" data-testid="item-delete" @click="emit('remove')">✕</button>
    </template>
    <form v-else class="row grow" @submit.prevent="save">
      <input v-model="name" aria-label="Nom" data-testid="edit-name" />
      <input v-model="qty" aria-label="Quantité" class="qty-input" data-testid="edit-qty" />
      <button class="primary" data-testid="edit-save">OK</button>
      <button type="button" @click="editing = false">Annuler</button>
    </form>
  </li>
</template>
