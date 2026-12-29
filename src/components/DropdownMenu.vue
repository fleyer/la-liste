<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

defineProps<{ label: string; testid?: string }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const onPointer = (e: Event) => { if (!root.value?.contains(e.target as Node)) open.value = false }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => { document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey) })
onUnmounted(() => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) })
</script>

<template>
  <div ref="root" class="dropdown">
    <button class="dots" aria-haspopup="menu" :aria-expanded="open" :aria-label="label" :data-testid="testid" @click.stop.prevent="open = !open">⋯</button>
    <div v-if="open" class="dropdown-menu" role="menu" @click="open = false">
      <slot />
    </div>
  </div>
</template>
