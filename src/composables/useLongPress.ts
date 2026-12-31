import { onUnmounted } from 'vue'

export const LONG_PRESS_MS = 500
export const MOVE_TOLERANCE = 10

/**
 * Appui prolongé (spec 15) : annulé si le pointeur bouge (défilement) ou est relevé trop tôt.
 * `enabled` écarte les appuis à ignorer.
 */
export function useLongPress(onLongPress: () => void, enabled: (e: PointerEvent) => boolean = () => true) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let origin = { x: 0, y: 0 }
  let fired = false
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null } }
  function onDown(e: PointerEvent) {
    fired = false
    if (e.button !== 0 || !enabled(e)) return
    origin = { x: e.clientX, y: e.clientY }
    cancel()
    timer = setTimeout(() => { timer = null; fired = true; navigator.vibrate?.(10); onLongPress() }, LONG_PRESS_MS)
  }
  function onMove(e: PointerEvent) {
    if (timer && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > MOVE_TOLERANCE) cancel()
  }
  /** Vrai une seule fois après un appui prolongé : le clic qui le suit est à ignorer. */
  function consumeFired() {
    const was = fired; fired = false
    return was
  }
  onUnmounted(cancel)
  return { onDown, onMove, cancel, consumeFired }
}
