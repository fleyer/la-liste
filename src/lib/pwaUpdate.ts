import { ref } from 'vue'

/** Une nouvelle version de l'app est installée et attend d'être activée (service worker, vite-plugin-pwa). */
export const updateAvailable = ref(false)
let apply: (() => Promise<void>) | null = null

/** Active la nouvelle version et recharge la page. */
export const applyUpdate = () => apply?.()

/** Enregistre le service worker (production uniquement : en dev il mettrait le serveur en cache). */
export function setupPwa() {
  if (!import.meta.env.PROD) return
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh() { updateAvailable.value = true },
      // app ouverte longtemps (en magasin) : chercher une nouvelle version toutes les heures
      onRegisteredSW(_url, registration) { if (registration) setInterval(() => void registration.update(), 3_600_000) },
    })
    apply = () => update(true)
  })
}
