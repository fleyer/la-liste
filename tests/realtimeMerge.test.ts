import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDetail } from '@/stores/detail'
import type { Item, List } from '@/lib/types'

const list: List = { id: 'l', name: 'Courses', owner_id: 'me', invite_code: 'c', created_at: '' }
const item: Item = { id: 'i', list_id: 'l', group_id: null, name: 'Pomme', quantity: null, checked: false,
  checked_at: null, position: 0, created_at: '' }
const row = (patch: Partial<Item> = {}) => ({ ...item, ...patch }) as unknown as Record<string, unknown>

describe('fusion des événements temps réel', () => {
  let d: ReturnType<typeof useDetail>
  beforeEach(() => {
    setActivePinia(createPinia()); d = useDetail()
    d.list = list; d.items = [item]; d.loading = false
  })

  it('UPDATE remplace la ligne de même id, INSERT l\'ajoute une seule fois, DELETE la retire', () => {
    expect(d.applyChange({ table: 'items', type: 'UPDATE', row: row({ checked: true }) })).toBe(true)
    expect(d.items).toEqual([{ ...item, checked: true }])
    d.applyChange({ table: 'items', type: 'INSERT', row: row({ id: 'j' }) })
    d.applyChange({ table: 'items', type: 'INSERT', row: row({ id: 'j' }) })
    expect(d.items.map((i) => i.id)).toEqual(['i', 'j'])
    d.applyChange({ table: 'items', type: 'DELETE', row: { id: 'i' } })
    expect(d.items.map((i) => i.id)).toEqual(['j'])
  })

  it('ignore les lignes d\'une autre liste', () => {
    d.applyChange({ table: 'items', type: 'INSERT', row: row({ id: 'x', list_id: 'autre' }) })
    d.applyChange({ table: 'items', type: 'DELETE', row: { id: 'inconnu' } })
    expect(d.items).toEqual([item])
    expect(d.applyChange({ table: 'list_members', type: 'DELETE', row: { list_id: 'autre' } })).toBe(true)
  })

  it('demande un rechargement pour les membres ou pendant le chargement', () => {
    expect(d.applyChange({ table: 'list_members', type: 'DELETE', row: { list_id: 'l' } })).toBe(false)
    d.loading = true
    expect(d.applyChange({ table: 'items', type: 'UPDATE', row: row() })).toBe(false)
  })
})
