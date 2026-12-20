export type AuthErrorCode = 'invalid_code' | 'expired' | 'rate_limit' | 'invalid_email' | 'other'

export class AuthFailure extends Error {
  constructor(public code: AuthErrorCode, message: string = code) { super(message) }
}

export const AUTH_MESSAGES: Record<AuthErrorCode, string> = {
  invalid_code: 'Code incorrect.',
  expired: 'Code incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.',
  rate_limit: "Trop de demandes. Patientez un peu avant de redemander un code.",
  invalid_email: 'Adresse e-mail invalide.',
  other: 'Une erreur est survenue. Réessayez.',
}

/** Traduit une erreur Supabase Auth (code, statut ou message) en code applicatif. */
export function mapSupabaseAuthError(e: { code?: string; status?: number; message?: string }): AuthFailure {
  const code = e.code ?? ''
  const msg = (e.message ?? '').toLowerCase()
  if (e.status === 429 || code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('security purposes'))
    return new AuthFailure('rate_limit', e.message)
  if (code === 'otp_expired' || msg.includes('expired') || msg.includes('invalid') && msg.includes('token'))
    return new AuthFailure('expired', e.message)
  if (code === 'validation_failed' || code === 'email_address_invalid' || msg.includes('email address') && msg.includes('invalid'))
    return new AuthFailure('invalid_email', e.message)
  return new AuthFailure('other', e.message)
}

/** Erreur renvoyée par Supabase dans l'URL (#error=…&error_code=otp_expired) après un lien invalide. */
export function parseAuthUrlError(hash: string, search = ''): AuthErrorCode | null {
  const raw = hash.includes('error') ? hash.slice(hash.indexOf('error')) : search.replace(/^\?/, '')
  const params = new URLSearchParams(raw)
  const code = params.get('error_code'); const err = params.get('error')
  if (!code && !err) return null
  return code === 'otp_expired' ? 'expired' : 'other'
}
