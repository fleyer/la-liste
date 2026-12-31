import { onMounted, onUnmounted } from 'vue'

/** Appelle `callback` au retour sur l'onglet (pas au simple focus, qui se déclenche dès qu'on revient des outils de développement). */
export function useOnVisible(callback: () => void) {
  const onChange = () => { if (document.visibilityState === 'visible') callback() }
  onMounted(() => document.addEventListener('visibilitychange', onChange))
  onUnmounted(() => document.removeEventListener('visibilitychange', onChange))
}
