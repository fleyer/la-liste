import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { cleanCode, isCompleteCode, isValidEmail, normalizeEmail } from '@/lib/logic'
import { AuthFailure, mapSupabaseAuthError, parseAuthUrlError } from '@/lib/authErrors'
import { LOCK_SECONDS, MAX_FAILURES, RESEND_DELAY, useEmailLogin } from '@/lib/emailLogin'

describe('e-mail et code', () => {
  it('normalise et valide les e-mails', () => {
    expect(normalizeEmail('  Foo@Bar.FR ')).toBe('foo@bar.fr')
    expect(isValidEmail('a@b.fr')).toBe(true)
    for (const bad of ['', 'abc', 'a@b', 'a b@c.fr', '@b.fr', 'a@.fr']) expect(isValidEmail(bad), bad).toBe(false)
  })
  it('nettoie le code collé (espaces, tirets, lettres, longueur)', () => {
    expect(cleanCode('123 456')).toBe('123456')
    expect(cleanCode('123-456')).toBe('123456')
    expect(cleanCode('12a3b4')).toBe('1234')
    expect(cleanCode('1234567890')).toBe('123456')
    expect(isCompleteCode('123456')).toBe(true)
    expect(isCompleteCode('12345')).toBe(false)
  })
})

describe('erreurs Supabase', () => {
  it('mappe les cas connus', () => {
    expect(mapSupabaseAuthError({ status: 429 }).code).toBe('rate_limit')
    expect(mapSupabaseAuthError({ code: 'over_email_send_rate_limit' }).code).toBe('rate_limit')
    expect(mapSupabaseAuthError({ code: 'otp_expired' }).code).toBe('expired')
    expect(mapSupabaseAuthError({ message: 'Token has expired or is invalid' }).code).toBe('expired')
    expect(mapSupabaseAuthError({ code: 'email_address_invalid' }).code).toBe('invalid_email')
    expect(mapSupabaseAuthError({ message: 'boom' }).code).toBe('other')
  })
  it('lit les erreurs de lien dans l\'URL', () => {
    expect(parseAuthUrlError('#error=access_denied&error_code=otp_expired&error_description=x')).toBe('expired')
    expect(parseAuthUrlError('#/login?x=1&error=server_error')).toBe('other')
    expect(parseAuthUrlError('#/list/1')).toBeNull()
    expect(parseAuthUrlError('', '?error=access_denied&error_code=otp_expired')).toBe('expired')
  })
})

function setup(opts: { request?: () => Promise<void>; verify?: (e: string, c: string) => Promise<void> } = {}) {
  const request = vi.fn(opts.request ?? (async () => {}))
  const verify = vi.fn(opts.verify ?? (async () => {}))
  const success = vi.fn()
  let api!: ReturnType<typeof useEmailLogin>
  mount(defineComponent({ setup() { api = useEmailLogin({ request, verify }, success); return () => h('div') } }))
  return { api, request, verify, success }
}
const tick = () => vi.advanceTimersByTimeAsync(0)

describe('useEmailLogin', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('e-mail invalide : erreur, aucun appel', async () => {
    const { api, request } = setup()
    api.email.value = 'nope'
    await api.submitEmail()
    expect(api.error.value).toBe('Adresse e-mail invalide.')
    expect(request).not.toHaveBeenCalled()
    expect(api.step.value).toBe('email')
  })

  it('e-mail valide : normalisé, passe à l\'étape code, délai de renvoi', async () => {
    const { api, request } = setup()
    api.email.value = ' Moi@Test.FR '
    await api.submitEmail()
    expect(request).toHaveBeenCalledWith('moi@test.fr')
    expect(api.step.value).toBe('code')
    expect(api.cooldown.value).toBe(RESEND_DELAY)
    expect(api.canResend.value).toBe(false)
    await api.resend()
    expect(request).toHaveBeenCalledTimes(1) // refusé pendant le délai
    await vi.advanceTimersByTimeAsync(RESEND_DELAY * 1000)
    expect(api.canResend.value).toBe(true)
    await api.resend()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('erreur d\'envoi (limite) : reste sur l\'étape e-mail', async () => {
    const { api } = setup({ request: async () => { throw new AuthFailure('rate_limit') } })
    api.email.value = 'a@b.fr'
    await api.submitEmail()
    expect(api.step.value).toBe('email')
    expect(api.error.value).toContain('Trop de demandes')
  })

  it('validation automatique à la 6e saisie, puis succès', async () => {
    const { api, verify, success } = setup()
    api.email.value = 'a@b.fr'; await api.submitEmail()
    api.setCode('12345'); await tick()
    expect(verify).not.toHaveBeenCalled()
    api.setCode('123 456'); await tick()
    expect(verify).toHaveBeenCalledWith('a@b.fr', '123456')
    expect(success).toHaveBeenCalledTimes(1)
  })

  it('code incorrect : message, saisie vidée, pas de succès', async () => {
    const { api, success } = setup({ verify: async () => { throw new AuthFailure('invalid_code') } })
    api.email.value = 'a@b.fr'; await api.submitEmail()
    api.setCode('111111'); await tick()
    expect(api.error.value).toBe('Code incorrect.')
    expect(api.code.value).toBe('')
    expect(success).not.toHaveBeenCalled()
  })

  it(`blocage ${LOCK_SECONDS}s après ${MAX_FAILURES} échecs`, async () => {
    const { api, verify } = setup({ verify: async () => { throw new AuthFailure('invalid_code') } })
    api.email.value = 'a@b.fr'; await api.submitEmail()
    for (let i = 0; i < MAX_FAILURES; i++) { api.setCode('111111'); await tick() }
    expect(api.lock.value).toBe(LOCK_SECONDS)
    expect(verify).toHaveBeenCalledTimes(MAX_FAILURES)
    api.setCode('222222'); await tick()
    expect(verify).toHaveBeenCalledTimes(MAX_FAILURES) // bloqué
    expect(api.error.value).toContain('Patientez')
    await vi.advanceTimersByTimeAsync(LOCK_SECONDS * 1000)
    api.setCode('333333'); await tick()
    expect(verify).toHaveBeenCalledTimes(MAX_FAILURES + 1)
  })

  it('changer d\'e-mail revient à la première étape', async () => {
    const { api } = setup()
    api.email.value = 'a@b.fr'; await api.submitEmail()
    api.changeEmail()
    expect(api.step.value).toBe('email')
  })
})
