import { computed, onUnmounted, ref } from 'vue'
import { AuthFailure, AUTH_MESSAGES } from './authErrors'
import { isNetworkError } from './networkError'
import { isValidEmail, normalizeEmail } from './logic'

export const RESEND_DELAY = 60

/** Parcours e-mail : saisie de l'adresse → lien envoyé. Gère le délai de renvoi. */
export function useEmailLogin(request: (email: string) => Promise<void>) {
  const step = ref<'email' | 'sent'>('email')
  const email = ref('')
  const error = ref('')
  const busy = ref(false)
  const cooldown = ref(0) // secondes avant de pouvoir renvoyer
  const timer = setInterval(() => { if (cooldown.value > 0) cooldown.value-- }, 1000)
  onUnmounted(() => clearInterval(timer))

  const canResend = computed(() => cooldown.value === 0 && !busy.value)

  async function send(): Promise<boolean> {
    error.value = ''
    if (!isValidEmail(email.value)) { error.value = AUTH_MESSAGES.invalid_email; return false }
    email.value = normalizeEmail(email.value)
    busy.value = true
    try { await request(email.value); cooldown.value = RESEND_DELAY; return true }
    catch (e) { error.value = AUTH_MESSAGES[e instanceof AuthFailure ? e.code : isNetworkError(e) ? 'offline' : 'other']; return false }
    finally { busy.value = false }
  }
  async function submitEmail() { if (await send()) step.value = 'sent' }
  async function resend() { if (canResend.value) await send() }
  function changeEmail() { step.value = 'email'; error.value = '' }

  return { step, email, error, busy, cooldown, canResend, submitEmail, resend, changeEmail }
}
