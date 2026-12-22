/** Échec réseau (pas une erreur métier / RLS) : l'opération peut être rejouée plus tard. */
export class NetworkError extends Error {
  constructor(message = 'Réseau indisponible') { super(message); this.name = 'NetworkError' }
}

const NETWORK_RE = /failed to fetch|networkerror|network request failed|load failed|fetch failed/i
export const looksLikeNetworkFailure = (message: string) => NETWORK_RE.test(message)
export const isNetworkError = (e: unknown) =>
  e instanceof NetworkError || (e instanceof Error && looksLikeNetworkFailure(e.message))
