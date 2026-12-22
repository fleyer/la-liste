<script setup lang="ts">
import { ref } from 'vue'
import { applyUpdate, updateAvailable } from '@/lib/pwaUpdate'
const dismissed = ref(false)
</script>

<template>
  <div v-if="updateAvailable && !dismissed" class="net-banner" role="status" data-testid="update-prompt">
    <span>Une nouvelle version de l'application est disponible.</span>
    <button class="primary" data-testid="update-apply" @click="applyUpdate()">Mettre à jour</button>
    <button data-testid="update-later" @click="dismissed = true">Plus tard</button>
  </div>
</template>
