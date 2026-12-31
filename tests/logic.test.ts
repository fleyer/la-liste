import { describe, expect, it } from 'vitest'
import { buildSections, counts, flattenSections, inviteLink, isAllDone, matchGroups, takenItems } from '@/lib/logic'
import type { Group, Item } from '@/lib/types'

const g = (id: string, position = 0): Group => ({ id, list_id: 'l', name: id, position, created_at: '2024-01-0' + (position + 1) })
const mk = (id: string, group_id: string | null, checked = false): Item => ({
  id, list_id: 'l', group_id, name: id, quantity: null, checked, checked_at: null, position: 0, created_at: '2024-01-01T00:00:0' + id.length,
})

describe('buildSections', () => {
  const groups = [g('B', 1), g('A', 0)]
  const items = [mk('1', 'A'), mk('22', 'A', true), mk('333', 'B', true), mk('4444', null)]

  it('trie les groupes et place « Divers » à la fin', () => {
    const s = buildSections(groups, items, 'all')
    expect(s.map((x) => x.group?.id ?? null)).toEqual(['A', 'B', null])
    expect(s[0].done).toBe(1)
    expect(s[0].total).toBe(2)
  })

  it('filtre « todo » masque cochés et groupes entièrement cochés', () => {
    const s = buildSections(groups, items, 'todo')
    expect(s.map((x) => x.group?.id ?? null)).toEqual(['A', null])
    expect(s[0].items.map((i) => i.id)).toEqual(['1'])
    expect(s[0].total).toBe(2) // compteurs sur l'ensemble
  })

  it('masque « Divers » vide', () => {
    expect(buildSections([], [], 'all')).toEqual([])
  })

  it('article avec groupe inconnu → Divers', () => {
    const s = buildSections([], [mk('1', 'ghost')], 'all')
    expect(s[0].group).toBeNull()
    expect(s[0].items).toHaveLength(1)
  })

  it('garde un groupe vide en mode all, pas en todo', () => {
    expect(buildSections([g('E')], [], 'all')).toHaveLength(1)
    expect(buildSections([g('E')], [], 'todo')).toHaveLength(0)
  })
})

describe('helpers', () => {
  it('counts', () => expect(counts([mk('1', null, true), mk('2', null)])).toEqual({ total: 2, done: 1, remaining: 1 }))
  it('isAllDone', () => {
    expect(isAllDone([])).toBe(false)
    expect(isAllDone([mk('1', null, true)])).toBe(true)
    expect(isAllDone([mk('1', null, true), mk('2', null)])).toBe(false)
  })
  it('inviteLink retire hash existant', () => {
    expect(inviteLink('https://x.github.io/app/#/list/1', 'abc')).toBe('https://x.github.io/app/#/join/abc')
  })
})

describe('flattenSections', () => {
  const groups = [g('A', 0), g('B', 1)]
  const items = [mk('1', 'A'), mk('22', 'A', true), mk('333', 'B'), mk('4444', null)]

  it('aplatit en une seule section, ordre des groupes conservé, compteurs cumulés', () => {
    const flat = flattenSections(buildSections(groups, items, 'todo'))
    expect(flat).toHaveLength(1)
    expect(flat[0].group).toBeNull()
    expect(flat[0].items.map((i) => i.id)).toEqual(['1', '333', '4444'])
    expect(flat[0].total).toBe(4)
    expect(flat[0].done).toBe(1)
  })
  it('rien à afficher → aucune section', () => {
    expect(flattenSections(buildSections(groups, [mk('1', 'A', true)], 'todo'))).toEqual([])
  })
})

describe('takenItems', () => {
  const at = (id: string, checked_at: string | null, checked = true): Item => ({ ...mk(id, null, checked), checked_at })
  it('ne garde que les cochés, du plus récent au plus ancien', () => {
    const r = takenItems([at('a', '2024-01-01T10:00:00Z'), at('bb', '2024-01-01T12:00:00Z'), at('ccc', null, false)])
    expect(r.map((i) => i.id)).toEqual(['bb', 'a'])
  })
  it('filtre par la recherche et gère le vide', () => {
    const items = [at('lait', '2024-01-01T10:00:00Z'), at('pain', '2024-01-01T11:00:00Z')]
    expect(takenItems(items, 'LAI').map((i) => i.id)).toEqual(['lait'])
    expect(takenItems(items, 'zzz')).toEqual([])
    expect(takenItems([])).toEqual([])
  })
  it('sans checked_at, retombe sur l\'ordre habituel', () => {
    expect(takenItems([at('bb', null), at('a', null)]).map((i) => i.id)).toEqual(['a', 'bb'])
  })
})

describe('groupes et recherche (spec 17)', () => {
  const groups = [{ ...g('Pâtes carbo', 1) }, { ...g('Lasagnes', 0) }, { ...g('Vide', 2) }]
  const items = [mk('1', 'Lasagnes', true), mk('22', 'Lasagnes'), mk('333', 'Pâtes carbo'), mk('4444', null)]
  it('matchGroups : accents, casse, ordre, compteurs, groupes vides exclus', () => {
    expect(matchGroups(groups, items, 'LASAGNE').map((m) => [m.group?.id, m.done, m.total])).toEqual([['Lasagnes', 1, 2]])
    expect(matchGroups(groups, items, 'pates').map((m) => m.group?.id)).toEqual(['Pâtes carbo'])
    expect(matchGroups(groups, items, 'vide')).toEqual([])
    expect(matchGroups(groups, items, '')).toEqual([])
    expect(matchGroups(groups, items, 'div').map((m) => m.group)).toEqual([null])
  })
  it('matchGroups : plusieurs groupes, dans l\'ordre des groupes', () => {
    expect(matchGroups(groups, items, 'a').map((m) => m.group?.id)).toEqual(['Lasagnes', 'Pâtes carbo'])
  })
  it('buildSections : le nom du groupe trouvé montre tous ses articles', () => {
    const s = buildSections(groups, items, 'all', 'lasagne')
    expect(s).toHaveLength(1)
    expect(s[0].items.map((i) => i.id)).toEqual(['1', '22'])
    expect(buildSections(groups, items, 'todo', 'lasagne')[0].items.map((i) => i.id)).toEqual(['22'])
  })
})
