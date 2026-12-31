import { onMounted, onUnmounted, type Ref } from 'vue'

/** Ferme un menu au clic en dehors de `root` ou avec Échap. */
export function useDismiss(root: Ref<HTMLElement | null>, open: Ref<boolean>) {
  const onPointer = (e: Event) => { if (!root.value?.contains(e.target as Node)) open.value = false }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
  onMounted(() => { document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey) })
  onUnmounted(() => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) })
}
