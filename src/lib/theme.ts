export type Theme = 'light' | 'dark'

export const THEME_KEY = 'theme'

/** Choix mémorisé par l'utilisateur, ou null s'il n'en a pas fait. */
export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch { return null }
}

export function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Thème effectif : choix mémorisé, sinon réglage du système. */
export function currentTheme(): Theme {
  return storedTheme() ?? systemTheme()
}

/** Force un thème : attribut sur <html> (lu par le CSS) + mémorisation. */
export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme)
  try { localStorage.setItem(THEME_KEY, theme) } catch { /* stockage indisponible : vaut pour la session */ }
}
