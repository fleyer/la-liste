import { computed, onUnmounted, ref } from 'vue'
import { AuthFailure, AUTH_MESSAGES } from './authErrors'
import { cleanCode, isCompleteCode, isValidEmail, normalizeEmail } from './logic'

export const RESEND_DELAY = 60
export const MAX_FAILURES = 5
export const LOCK_SECONDS = 30

interface Api {
  request(email: string): Promise<void>
  verify(email: string, code: string): Promise<void>
}

/** Parcours e-mail : saisie de l'adresse → saisie du code. Gère délai de renvoi et blocage après échecs. */
export function useEmailLogin(api: Api, onSuccess: () => void | Promise<void>) {
  const step = ref<'email' | 'code'>('email')
  const email = ref('')
  const code = ref('')
  const error = ref('')
  const busy = ref(false)
  const cooldown = ref(0) // secondes avant de pouvoir renvoyer
  const lock = ref(0) // secondes de blocage après trop d'échecs
  let failures = 0
  const timer = setInterval(() => {
    if (cooldown.value > 0) cooldown.value--
    if (lock.value > 0) lock.value--
  }, 1000)
  onUnmounted(() => clearInterval(timer))

  const canResend = computed(() => cooldown.value === 0 && !busy.value)
  const fail = (e: unknown) => {
    error.value = AUTH_MESSAGES[e instanceof AuthFailure ? e.code : 'other']
    return e instanceof AuthFailure ? e.code : 'other'
  }

  async function send(): Promise<boolean> {
    error.value = ''
    if (!isValidEmail(email.value)) { error.value = AUTH_MESSAGES.invalid_email; return false }
    email.value = normalizeEmail(email.value)
    busy.value = true
    try { await api.request(email.value); cooldown.value = RESEND_DELAY; return true }
    catch (e) { fail(e); return false }
    finally { busy.value = false }
  }
  async function submitEmail() {
    if (await send()) { step.value = 'code'; code.value = '' }
  }
  async function resend() {
    if (!canResend.value) return
    if (await send()) code.value = ''
  }
  function changeEmail() { step.value = 'email'; code.value = ''; error.value = '' }

  function setCode(raw: string) {
    code.value = cleanCode(raw)
    if (isCompleteCode(code.value)) void verify()
  }
  async function verify() {
    if (busy.value) return
    if (lock.value > 0) { error.value = `Trop d'essais. Patientez ${lock.value} s.`; return }
    if (!isCompleteCode(code.value)) { error.value = 'Saisissez les 6 chiffres du code.'; return }
    error.value = ''; busy.value = true
    try {
      await api.verify(email.value, code.value)
      failures = 0
      await onSuccess()
    } catch (e) {
      const c = fail(e)
      code.value = ''
      if ((c === 'invalid_code' || c === 'expired') && ++failures >= MAX_FAILURES) { lock.value = LOCK_SECONDS; failures = 0 }
    } finally { busy.value = false }
  }

  return { step, email, code, error, busy, cooldown, lock, canResend, submitEmail, resend, changeEmail, setCode, verify }
}
