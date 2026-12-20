<script setup lang="ts">
import { isConfigured } from '@/lib/config'
import ConfigMissing from '@/components/ConfigMissing.vue'
</script>

<template>
  <ConfigMissing v-if="!isConfigured" />
  <RouterView v-else />
</template>
