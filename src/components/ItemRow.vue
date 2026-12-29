<script setup lang="ts">
import { ref } from 'vue'
import type { Group, Item } from '@/lib/types'
import DropdownMenu from '@/components/DropdownMenu.vue'

const props = defineProps<{ item: Item; groups: Group[]; groupLabel?: string | null }>()
const emit = defineEmits<{
  toggle: []
  save: [patch: { name: string; quantity: string | null; group_id: string | null }]
  remove: []
}>()
const editing = ref(false)
const name = ref(''); const qty = ref(''); const groupId = ref('')
function edit() { name.value = props.item.name; qty.value = props.item.quantity ?? ''; groupId.value = props.item.group_id ?? ''; editing.value = true }
function save() {
  if (name.value.trim()) emit('save', { name: name.value.trim(), quantity: qty.value.trim() || null, group_id: groupId.value || null })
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
        <small v-if="groupLabel" class="tag muted" data-testid="item-group">{{ groupLabel }}</small>
      </label>
      <DropdownMenu :label="`Actions pour ${item.name}`" testid="item-menu">
        <button data-testid="item-edit" @click="edit">✏️ Modifier</button>
        <button class="danger" data-testid="item-delete" @click="emit('remove')">🗑 Supprimer</button>
      </DropdownMenu>
    </template>
    <form v-else class="edit-form grow" @submit.prevent="save" @keydown.esc="editing = false">
      <input v-model="name" aria-label="Nom" class="edit-name" data-testid="edit-name" />
      <input v-model="qty" aria-label="Quantité" placeholder="Qté" class="edit-qty" data-testid="edit-qty" />
      <select v-model="groupId" aria-label="Groupe" class="edit-group" data-testid="edit-group">
        <option value="">Divers</option>
        <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>
      <div class="edit-actions">
        <button class="primary" data-testid="edit-save">OK</button>
        <button type="button" @click="editing = false">Annuler</button>
      </div>
    </form>
  </li>
</template>
