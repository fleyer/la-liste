import { defineStore } from 'pinia'
import { ref } from 'vue'
import { repo } from '@/lib'
import type { AppUser } from '@/lib/types'

export const useAuth = defineStore('auth', () => {
  const user = ref<AppUser | null>(null)
  const loading = ref(true)
  const linkError = ref('') // lien magique ouvert dans un autre navigateur
  let ready: Promise<void> | null = null

  /** Initialise une seule fois la session et l'écoute des changements. */
  function init() {
    if (!ready) {
      ready = (async () => {
        repo.onAuthChange((u) => { user.value = u })
        const hadCode = new URL(location.href).searchParams.has('code')
        user.value = await repo.getUser()
        // un ?code= (PKCE) sans session obtenue : lien ouvert hors du navigateur de la demande
        if (hadCode && !user.value) linkError.value = 'wrong-browser'
        loading.value = false
      })()
    }
    return ready
  }
  async function signIn() { await repo.signIn(); user.value = await repo.getUser() }
  async function requestEmailLogin(email: string) { await repo.requestEmailLogin(email) }
  async function verifyEmailCode(email: string, code: string) {
    await repo.verifyEmailCode(email, code); user.value = await repo.getUser()
  }
  async function signOut() { await repo.signOut(); user.value = null }
  return { user, loading, linkError, init, signIn, requestEmailLogin, verifyEmailCode, signOut }
})
