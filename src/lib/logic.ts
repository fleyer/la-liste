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
/** Minuscules, sans accents, espaces compactés : base de la recherche et des suggestions. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function buildSections(groups: Group[], items: Item[], filter: Filter, query = ''): Section[] {
  const q = normalize(query)
  const sections: Section[] = []
  const make = (group: Group | null, all: Item[]): Section => {
    const sorted = [...all].sort(byPos)
    // le texte correspond au nom du groupe (spec 17) : tous ses articles sont montrés, même si leur nom ne correspond pas
    const byGroup = !!q && normalize(group?.name ?? 'Divers').includes(q)
    return {
      group,
      items: sorted.filter((i) => (filter !== 'todo' || !i.checked) && (!q || byGroup || normalize(i.name).includes(q))),
      done: all.filter((i) => i.checked).length,
      total: all.length,
    }
  }
  for (const g of [...groups].sort(byPos)) sections.push(make(g, items.filter((i) => i.group_id === g.id)))
  const groupIds = new Set(groups.map((g) => g.id))
  const loose = items.filter((i) => !i.group_id || !groupIds.has(i.group_id))
  sections.push(make(null, loose))
  if (filter === 'todo' || q) {
    // masque les sections vides une fois filtrées (groupes entièrement cochés, sans résultat, ou « Divers » vide)
    return sections.filter((s) => s.items.length > 0)
  }
  // en mode « tout », « Divers » n'apparaît que s'il contient quelque chose
  return sections.filter((s) => s.group !== null || s.total > 0)
}

export interface GroupMatch { group: Group | null; done: number; total: number }

/** Groupes non vides dont le nom correspond à la recherche (spec 17), dans l'ordre des groupes puis « Divers ». */
export function matchGroups(groups: Group[], items: Item[], query: string): GroupMatch[] {
  const q = normalize(query)
  if (!q) return []
  const ids = new Set(groups.map((g) => g.id))
  const make = (group: Group | null, all: Item[]): GroupMatch => ({ group, done: all.filter((i) => i.checked).length, total: all.length })
  return [
    ...[...groups].sort(byPos).map((g) => make(g, items.filter((i) => i.group_id === g.id))),
    make(null, items.filter((i) => !i.group_id || !ids.has(i.group_id))),
  ].filter((m) => m.total > 0 && normalize(m.group?.name ?? 'Divers').includes(q))
}

/** Articles cochés (section « Pris »), filtrés par la recherche, du plus récemment coché au plus ancien. */
export function takenItems(items: Item[], query = '', groups: Group[] = []): Item[] {
  const q = normalize(query)
  const gname = (i: Item) => normalize(groups.find((g) => g.id === i.group_id)?.name ?? 'Divers')
  return items
    // le nom du groupe compte aussi (spec 17), comme dans buildSections
    .filter((i) => i.checked && (!q || normalize(i.name).includes(q) || gname(i).includes(q)))
    .sort((a, b) => (b.checked_at ?? '').localeCompare(a.checked_at ?? '') || byPos(a, b))
}

/** Vue « dégroupée » : une seule section plate, ordre des groupes conservé. */
export function flattenSections(sections: Section[]): Section[] {
  const items = sections.flatMap((s) => s.items)
  if (!items.length) return []
  return [{ group: null, items, done: sections.reduce((n, s) => n + s.done, 0), total: sections.reduce((n, s) => n + s.total, 0) }]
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

export interface Suggestion { name: string; quantity: string | null }
export interface HistoryEntry { name: string; quantity: string | null }

/**
 * Suggestions pour une saisie : historique (fréquence) + catalogue.
 * Classement : préfixe avant « contient », puis fréquence, puis historique avant catalogue.
 */
export function suggest(
  input: string, history: HistoryEntry[], catalog: string[], exclude: string[] = [], limit = 6,
): Suggestion[] {
  const q = normalize(input)
  if (!q) return []
  const excluded = new Set(exclude.map(normalize))
  const pool = new Map<string, { name: string; quantity: string | null; freq: number; hist: boolean }>()
  // history est trié du plus récent au plus ancien : la 1ʳᵉ quantité rencontrée est la dernière utilisée
  for (const h of history) {
    const k = normalize(h.name)
    if (!k) continue
    const e = pool.get(k)
    if (e) e.freq++
    else pool.set(k, { name: h.name, quantity: h.quantity, freq: 1, hist: true })
  }
  for (const c of catalog) {
    const k = normalize(c)
    if (!pool.has(k)) pool.set(k, { name: c, quantity: null, freq: 0, hist: false })
  }
  const scored: { s: Suggestion; prefix: boolean; freq: number; hist: boolean }[] = []
  for (const [k, e] of pool) {
    if (excluded.has(k) || k === q && !e.hist) continue
    const idx = k.indexOf(q)
    if (idx < 0) continue
    scored.push({ s: { name: e.name, quantity: e.quantity }, prefix: idx === 0 || k.split(' ').some((w) => w.startsWith(q)), freq: e.freq, hist: e.hist })
  }
  scored.sort((a, b) =>
    Number(b.prefix) - Number(a.prefix) || b.freq - a.freq || Number(b.hist) - Number(a.hist) || a.s.name.localeCompare(b.s.name, 'fr'))
  return scored.slice(0, limit).map((x) => x.s)
}

export const normalizeEmail = (s: string) => s.trim().toLowerCase()
export const isValidEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(s))


// --- sélection multiple (spec 15) ---
/** Ajoute l'id s'il est absent, le retire sinon. */
export const toggleId = (ids: string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
/** Retire de la sélection les articles qui n'existent plus. */
export const pruneIds = (ids: string[], items: { id: string }[]): string[] => {
  const present = new Set(items.map((i) => i.id))
  return ids.filter((id) => present.has(id))
}
/** Vrai si la sélection est non vide et que tous ses articles sont déjà cochés (le bouton devient « Décocher »). */
export const allSelectedChecked = (ids: string[], items: { id: string; checked: boolean }[]): boolean =>
  ids.length > 0 && ids.every((id) => items.find((i) => i.id === id)?.checked)
