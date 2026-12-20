import { defineStore } from 'pinia'
import { ref } from 'vue'
import { repo } from '@/lib'
import type { AppUser } from '@/lib/types'

export const useAuth = defineStore('auth', () => {
  const user = ref<AppUser | null>(null)
  const loading = ref(true)
  let ready: Promise<void> | null = null

  /** Initialise une seule fois la session et l'écoute des changements. */
  function init() {
    if (!ready) {
      ready = (async () => {
        repo.onAuthChange((u) => { user.value = u })
        user.value = await repo.getUser()
        loading.value = false
      })()
    }
    return ready
  }
  async function signIn() { await repo.signIn(); user.value = await repo.getUser() }
  async function signOut() { await repo.signOut(); user.value = null }
  return { user, loading, init, signIn, signOut }
})
