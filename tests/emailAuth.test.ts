import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { isValidEmail, normalizeEmail } from '@/lib/logic'
import { AuthFailure, mapSupabaseAuthError, parseAuthUrlError } from '@/lib/authErrors'
import { RESEND_DELAY, useEmailLogin } from '@/lib/emailLogin'

describe('e-mail', () => {
  it('normalise et valide les e-mails', () => {
    expect(normalizeEmail('  Foo@Bar.FR ')).toBe('foo@bar.fr')
    expect(isValidEmail('a@b.fr')).toBe(true)
    for (const bad of ['', 'abc', 'a@b', 'a b@c.fr', '@b.fr', 'a@.fr']) expect(isValidEmail(bad), bad).toBe(false)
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

function setup(impl: () => Promise<void> = async () => {}) {
  const request = vi.fn(impl)
  let api!: ReturnType<typeof useEmailLogin>
  mount(defineComponent({ setup() { api = useEmailLogin(request); return () => h('div') } }))
  return { api, request }
}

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

  it('e-mail valide : normalisé, lien envoyé, délai de renvoi', async () => {
    const { api, request } = setup()
    api.email.value = ' Moi@Test.FR '
    await api.submitEmail()
    expect(request).toHaveBeenCalledWith('moi@test.fr')
    expect(api.step.value).toBe('sent')
    expect(api.cooldown.value).toBe(RESEND_DELAY)
    await api.resend()
    expect(request).toHaveBeenCalledTimes(1) // refusé pendant le délai
    await vi.advanceTimersByTimeAsync(RESEND_DELAY * 1000)
    await api.resend()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('erreur d\'envoi (limite) : reste sur l\'étape e-mail', async () => {
    const { api } = setup(async () => { throw new AuthFailure('rate_limit') })
    api.email.value = 'a@b.fr'
    await api.submitEmail()
    expect(api.step.value).toBe('email')
    expect(api.error.value).toContain('Trop de demandes')
  })

  it('changer d\'e-mail revient à la première étape', async () => {
    const { api } = setup()
    api.email.value = 'a@b.fr'; await api.submitEmail()
    api.changeEmail()
    expect(api.step.value).toBe('email')
  })
})
