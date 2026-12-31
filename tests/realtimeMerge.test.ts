import { describe, expect, it } from 'vitest'
import { applyRemote } from '../src/lib/outbox'
import type { Item, List, ListDetail } from '../src/lib/types'

const list: List = { id: 'l', name: 'Courses', owner_id: 'me', invite_code: 'c', created_at: '' }
const item: Item = { id: 'i', list_id: 'l', group_id: null, name: 'Pomme', quantity: null, checked: false,
  checked_at: null, position: 0, created_at: '' }
const base: ListDetail = { list, groups: [], items: [item] }
const row = (patch: Partial<Item> = {}) => ({ ...item, ...patch }) as unknown as Record<string, unknown>

describe('fusion des événements temps réel', () => {
  it('UPDATE remplace la ligne de même id, INSERT l\'ajoute une seule fois, DELETE la retire', () => {
    let d = applyRemote(base, { table: 'items', type: 'UPDATE', row: row({ checked: true }) })
    expect(d.items).toEqual([{ ...item, checked: true }])
    d = applyRemote(d, { table: 'items', type: 'INSERT', row: row({ id: 'j' }) })
    d = applyRemote(d, { table: 'items', type: 'INSERT', row: row({ id: 'j' }) })
    expect(d.items.map((i) => i.id)).toEqual(['i', 'j'])
    d = applyRemote(d, { table: 'items', type: 'DELETE', row: { id: 'i' } })
    expect(d.items.map((i) => i.id)).toEqual(['j'])
  })

  it('ignore les lignes d\'une autre liste', () => {
    expect(applyRemote(base, { table: 'items', type: 'INSERT', row: row({ id: 'x', list_id: 'autre' }) })).toBe(base)
    expect(applyRemote(base, { table: 'items', type: 'DELETE', row: { id: 'inconnu' } })).toBe(base)
    expect(applyRemote(base, { table: 'lists', type: 'UPDATE', row: { ...list, id: 'autre' } })).toBe(base)
  })
})
