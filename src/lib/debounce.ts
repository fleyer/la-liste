export const RELOAD_DELAY = 300

/** Regroupe les appels rapprochés en un seul, après `ms` de calme. `cancel` abandonne l'appel en attente. */
export function debounce(fn: () => void, ms = RELOAD_DELAY) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => clearTimeout(timer)
  const run = () => { cancel(); timer = setTimeout(fn, ms) }
  return Object.assign(run, { cancel })
}
