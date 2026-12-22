<script setup lang="ts">
import { useNetwork } from '@/stores/network'
const n = useNetwork()
</script>

<template>
  <!-- la synchronisation en cours n'a plus de bandeau (elle décalait la page) : elle est signalée par l'icône du menu (AppHeader) -->
  <div v-if="!n.online || n.failed" class="net-banner" :class="{ off: !n.online }" role="status">
    <span v-if="!n.online" data-testid="offline-banner">Hors ligne — vos modifications seront envoyées au retour du réseau</span>
    <span v-if="!n.online && n.pending" data-testid="pending-count">{{ n.pending }} modification{{ n.pending > 1 ? 's' : '' }} en attente</span>
    <span v-if="n.failed" class="error" data-testid="sync-failed">
      {{ n.failed }} modification{{ n.failed > 1 ? 's' : '' }} n'{{ n.failed > 1 ? 'ont' : 'a' }} pas pu être appliquée{{ n.failed > 1 ? 's' : '' }}
      <button class="link" @click="n.dismissFailed()">OK</button>
    </span>
  </div>
</template>
