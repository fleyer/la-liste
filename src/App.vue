<script setup lang="ts">
import { isConfigured } from '@/lib/config'
import ConfigMissing from '@/components/ConfigMissing.vue'
import AppHeader from '@/components/AppHeader.vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import UpdatePrompt from '@/components/UpdatePrompt.vue'
</script>

<template>
  <ConfigMissing v-if="!isConfigured" />
  <template v-else>
    <AppHeader />
    <OfflineBanner />
    <UpdatePrompt />
    <RouterView />
  </template>
</template>
