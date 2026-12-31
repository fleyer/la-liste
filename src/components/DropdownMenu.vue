<script setup lang="ts">
import { ref } from 'vue'
import { useDismiss } from '@/composables/useDismiss'

defineProps<{ label: string; testid?: string }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
useDismiss(root, open)
</script>

<template>
  <div ref="root" class="dropdown">
    <button class="dots" aria-haspopup="menu" :aria-expanded="open" :aria-label="label" :data-testid="testid" @click.stop.prevent="open = !open">⋯</button>
    <div v-if="open" class="dropdown-menu" role="menu" @click="open = false">
      <slot />
    </div>
  </div>
</template>
