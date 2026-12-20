import { describe, expect, it } from 'vitest'
import { buildSections, normalize, suggest } from '@/lib/logic'
import { CATALOG } from '@/lib/catalog'
import type { Group, Item } from '@/lib/types'

const g = (id: string): Group => ({ id, list_id: 'l', name: id, position: 0, created_at: '2024-01-01' })
const mk = (id: string, name: string, group_id: string | null = null, checked = false): Item => ({
  id, list_id: 'l', group_id, name, quantity: null, checked, checked_at: null, position: 0, created_at: '2024-01-01T00:00:0' + id,
})

describe('normalize', () => {
  it('retire accents, casse et espaces multiples', () => {
    expect(normalize('  Crème   FRAÎCHE ')).toBe('creme fraiche')
    expect(normalize('Échalotes')).toBe('echalotes')
  })
})

describe('recherche (buildSections avec requête)', () => {
  const groups = [g('A'), g('B')]
  const items = [mk('1', 'Crème fraîche', 'A'), mk('2', 'Lait', 'A', true), mk('3', 'Crevettes', 'B'), mk('4', 'Pain')]

  it('ignore accents et casse', () => {
    const s = buildSections(groups, items, 'all', 'CREME')
    expect(s.flatMap((x) => x.items.map((i) => i.name))).toEqual(['Crème fraîche'])
  })
  it('masque les groupes sans résultat, garde les compteurs globaux', () => {
    const s = buildSections(groups, items, 'all', 'lait')
    expect(s).toHaveLength(1)
    expect(s[0].group?.id).toBe('A')
    expect(s[0].total).toBe(2)
    expect(s[0].done).toBe(1)
  })
  it('se combine avec « À acheter »', () => {
    expect(buildSections(groups, items, 'todo', 'lait')).toEqual([])
    expect(buildSections(groups, items, 'todo', 'cre').flatMap((x) => x.items)).toHaveLength(2)
  })
  it('requête vide = pas de filtre', () => {
    expect(buildSections(groups, items, 'all', '  ').flatMap((x) => x.items)).toHaveLength(4)
  })
  it('aucun résultat', () => expect(buildSections(groups, items, 'all', 'zzz')).toEqual([]))
})

describe('suggest', () => {
  const history = [
    { name: 'Lait d\'avoine', quantity: '1 L' },
    { name: 'Lait', quantity: '2 L' },
    { name: 'Lait', quantity: '1 L' },
    { name: 'Pâtes', quantity: '500 g' },
  ]
  it('vide si saisie vide', () => expect(suggest('', history, CATALOG)).toEqual([]))
  it('classe par fréquence et reprend la dernière quantité', () => {
    const r = suggest('lai', history, CATALOG)
    expect(r[0]).toEqual({ name: 'Lait', quantity: '2 L' })
    expect(r.map((x) => x.name)).toContain("Lait d'avoine")
  })
  it('dédoublonne historique / catalogue sans accents', () => {
    const r = suggest('pate', history, CATALOG)
    expect(r.filter((x) => x.name === 'Pâtes')).toHaveLength(1)
    expect(r[0].quantity).toBe('500 g')
  })
  it('puise dans le catalogue', () => {
    expect(suggest('epon', [], CATALOG).map((x) => x.name)).toContain('Éponges')
    expect(suggest('banan', [], CATALOG)[0]).toEqual({ name: 'Bananes', quantity: null })
  })
  it('exclut les articles déjà présents et limite le nombre', () => {
    expect(suggest('lait', history, CATALOG, ['lait']).map((x) => x.name)).not.toContain('Lait')
    expect(suggest('a', [], CATALOG, [], 3)).toHaveLength(3)
  })
  it('préfixe avant « contient »', () => {
    const r = suggest('po', [], ['Chapon', 'Poulet'])
    expect(r.map((x) => x.name)).toEqual(['Poulet', 'Chapon'])
  })
})
