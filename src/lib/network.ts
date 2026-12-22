import { reactive } from 'vue'

/** État réseau partagé entre la couche hors ligne (lib) et l'interface (store `useNetwork`). */
export const net = reactive({
  online: typeof navigator === 'undefined' || navigator.onLine !== false,
  pending: 0, // modifications en attente d'envoi
  syncing: false,
  failed: 0, // modifications abandonnées (erreur définitive)
  lastError: '',
})
