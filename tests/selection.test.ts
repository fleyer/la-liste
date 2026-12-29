import { describe, expect, it } from 'vitest'
import { allSelectedChecked, pruneIds, toggleId } from '@/lib/logic'

describe('sélection multiple', () => {
  it('toggleId ajoute puis retire', () => {
    expect(toggleId([], 'a')).toEqual(['a'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
  })
  it('pruneIds retire les articles disparus', () => {
    expect(pruneIds(['a', 'b', 'c'], [{ id: 'b' }, { id: 'c' }])).toEqual(['b', 'c'])
    expect(pruneIds([], [{ id: 'b' }])).toEqual([])
  })
  it('allSelectedChecked : « Décocher » seulement si tout est déjà coché', () => {
    const items = [{ id: 'a', checked: true }, { id: 'b', checked: false }]
    expect(allSelectedChecked(['a'], items)).toBe(true)
    expect(allSelectedChecked(['a', 'b'], items)).toBe(false)
    expect(allSelectedChecked([], items)).toBe(false)
  })
})
