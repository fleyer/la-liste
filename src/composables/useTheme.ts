import { onMounted, onUnmounted, ref } from 'vue'
import { applyTheme, currentTheme, storedTheme, type Theme } from '@/lib/theme'

/** Thème affiché : choix mémorisé, sinon réglage du système (suivi en direct tant qu'aucun choix n'est fait). */
export function useTheme() {
  const theme = ref<Theme>(currentTheme())
  const toggleTheme = () => { theme.value = theme.value === 'dark' ? 'light' : 'dark'; applyTheme(theme.value) }
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  const onSystem = () => { if (!storedTheme()) theme.value = currentTheme() }
  onMounted(() => media?.addEventListener('change', onSystem))
  onUnmounted(() => media?.removeEventListener('change', onSystem))
  return { theme, toggleTheme }
}
