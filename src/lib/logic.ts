import type { Filter, Group, Item } from './types'

export interface Section {
  group: Group | null // null = « Divers »
  items: Item[] // articles visibles (après filtre)
  done: number // calculés sur TOUS les articles du groupe
  total: number
}

const byPos = <T extends { position: number; created_at: string }>(a: T, b: T) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at)

/** Construit les sections affichées : groupes triés, puis « Divers ». */
export function buildSections(groups: Group[], items: Item[], filter: Filter): Section[] {
  const sections: Section[] = []
  const make = (group: Group | null, all: Item[]): Section => {
    const sorted = [...all].sort(byPos)
    return {
      group,
      items: filter === 'todo' ? sorted.filter((i) => !i.checked) : sorted,
      done: all.filter((i) => i.checked).length,
      total: all.length,
    }
  }
  for (const g of [...groups].sort(byPos)) sections.push(make(g, items.filter((i) => i.group_id === g.id)))
  const groupIds = new Set(groups.map((g) => g.id))
  const loose = items.filter((i) => !i.group_id || !groupIds.has(i.group_id))
  sections.push(make(null, loose))
  if (filter === 'todo') {
    // masque les sections vides une fois filtrées (groupes entièrement cochés, ou « Divers » vide)
    return sections.filter((s) => s.items.length > 0)
  }
  // en mode « tout », « Divers » n'apparaît que s'il contient quelque chose
  return sections.filter((s) => s.group !== null || s.total > 0)
}

export function counts(items: Item[]) {
  const total = items.length
  const done = items.filter((i) => i.checked).length
  return { total, done, remaining: total - done }
}

export function isAllDone(items: Item[]) {
  return items.length > 0 && items.every((i) => i.checked)
}

/** Lien d'invitation compatible hash router et sous-chemin GitHub Pages. */
export function inviteLink(base: string, code: string) {
  return `${base.split('#')[0]}#/join/${code}`
}
