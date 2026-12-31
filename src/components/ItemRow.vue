<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import type { Group, Item } from '@/lib/types'
import DropdownMenu from '@/components/DropdownMenu.vue'

const props = defineProps<{ item: Item; groups: Group[]; groupLabel?: string | null; selecting?: boolean; selected?: boolean; readonly?: boolean }>()
const emit = defineEmits<{
  toggle: []
  save: [patch: { name: string; quantity: string | null; group_id: string | null }]
  remove: []
  select: [] // démarre la sélection (appui prolongé ou menu)
  pick: [] // appui bref en mode sélection
}>()

// appui prolongé (spec 15) : annulé si le pointeur bouge (défilement) ou est relevé trop tôt
const LONG_PRESS_MS = 500; const MOVE_TOLERANCE = 10
let timer: ReturnType<typeof setTimeout> | null = null
let origin = { x: 0, y: 0 }
let fired = false // l'appui prolongé a eu lieu : le clic qui suit ne doit pas cocher l'article
const cancel = () => { if (timer) { clearTimeout(timer); timer = null } }
function onDown(e: PointerEvent) {
  fired = false
  if (props.selecting || editing.value || e.button !== 0 || (e.target as HTMLElement).closest('.dropdown')) return
  origin = { x: e.clientX, y: e.clientY }
  cancel()
  timer = setTimeout(() => { timer = null; fired = true; navigator.vibrate?.(10); emit('select') }, LONG_PRESS_MS)
}
function onMove(e: PointerEvent) {
  if (timer && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > MOVE_TOLERANCE) cancel()
}
function onClickCapture(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('.dropdown, .edit-form')) return
  if (fired) { fired = false; e.preventDefault(); e.stopPropagation(); return }
  if (props.selecting) { e.preventDefault(); e.stopPropagation(); emit('pick') }
}
onUnmounted(cancel)
const editing = ref(false)
const name = ref(''); const qty = ref(''); const groupId = ref('')
function edit() { name.value = props.item.name; qty.value = props.item.quantity ?? ''; groupId.value = props.item.group_id ?? ''; editing.value = true }
function save() {
  if (name.value.trim()) emit('save', { name: name.value.trim(), quantity: qty.value.trim() || null, group_id: groupId.value || null })
  editing.value = false
}
</script>

<template>
  <li class="item" :class="{ checked: item.checked, selecting, selected }" data-testid="item" :aria-selected="selecting ? !!selected : undefined"
    @pointerdown="onDown" @pointermove="onMove" @pointerup="cancel" @pointercancel="cancel" @pointerleave="cancel"
    @click.capture="onClickCapture" @contextmenu="(e) => { if (!editing) e.preventDefault() }">
    <template v-if="!editing">
      <label class="grow">
        <span v-if="selecting" class="sel-dot" :class="{ on: selected }" aria-hidden="true" data-testid="item-select">{{ selected ? '✓' : '' }}</span>
        <input v-else type="checkbox" :checked="item.checked" data-testid="item-check" @change="emit('toggle')" />
        <span class="name" data-testid="item-name">{{ item.name }}</span>
        <span v-if="item.quantity" class="qty muted">{{ item.quantity }}</span>
        <small v-if="groupLabel" class="tag muted" data-testid="item-group">{{ groupLabel }}</small>
      </label>
      <DropdownMenu v-if="!readonly" :label="`Actions pour ${item.name}`" testid="item-menu">
        <button data-testid="item-select-menu" @click="emit('select')">☑ Sélectionner</button>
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
