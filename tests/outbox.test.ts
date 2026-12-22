import { describe, expect, it } from 'vitest'
import { applyOp, compact, touchedIds, type Op } from '../src/lib/outbox'
import type { ListDetail } from '../src/lib/types'

let n = 0
const id = () => `op${++n}`
const add = (itemId: string, name = 'Lait'): Op => ({ opId: id(), type: 'addItem', id: itemId, listId: 'L', name, quantity: null, groupId: null, createdAt: 'now' })
const upd = (itemId: string, patch: Extract<Op, { type: 'updateItem' }>['patch']): Op => ({ opId: id(), type: 'updateItem', id: itemId, patch })
const del = (...ids: string[]): Op => ({ opId: id(), type: 'deleteItems', ids })
const checked = (ids: string[], c = true): Op => ({ opId: id(), type: 'setChecked', ids, checked: c })

describe('compact', () => {
  it('fusionne les updateItem d\'un même article (dernière valeur gagnante)', () => {
    const r = compact([upd('a', { checked: true }), upd('a', { name: 'X' }), upd('a', { checked: false })])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ type: 'updateItem', patch: { checked: false, name: 'X' } })
  })
  it('ne fusionne pas des articles différents', () => {
    expect(compact([upd('a', { checked: true }), upd('b', { checked: true })])).toHaveLength(2)
  })
  it('fusionne la modification d\'un article créé hors ligne dans sa création', () => {
    const r = compact([add('a'), upd('a', { name: 'Lait entier', quantity: '2' })])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ type: 'addItem', name: 'Lait entier', quantity: '2' })
  })
  it('garde un updateItem pour ce qu\'une création ne porte pas (checked)', () => {
    const r = compact([add('a'), upd('a', { checked: true })])
    expect(r.map((o) => o.type)).toEqual(['addItem', 'updateItem'])
  })
  it('création puis suppression = aucune opération', () => {
    expect(compact([add('a'), upd('a', { checked: true }), checked(['a']), del('a')])).toEqual([])
  })
  it('retire les modifications d\'un article supprimé ensuite, garde la suppression', () => {
    const r = compact([upd('a', { checked: true }), checked(['a', 'b']), del('a')])
    expect(r.map((o) => o.type)).toEqual(['setChecked', 'deleteItems'])
    expect(r[0]).toMatchObject({ ids: ['b'] })
  })
  it('deleteGroup est une barrière', () => {
    const dg: Op = { opId: id(), type: 'deleteGroup', id: 'g', withItems: false }
    expect(compact([upd('a', { group_id: 'g' }), dg, upd('a', { group_id: null })])).toHaveLength(3)
  })
  it('fusionne les renommages de groupe, y compris dans la création', () => {
    const ag: Op = { opId: id(), type: 'addGroup', id: 'g', listId: 'L', name: 'A', position: 0, createdAt: 'now' }
    const rg = (name: string): Op => ({ opId: id(), type: 'renameGroup', id: 'g', name })
    const r = compact([ag, rg('B'), rg('C')])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ type: 'addGroup', name: 'C' })
  })
  it('ne modifie pas le tableau d\'entrée', () => {
    const input = [upd('a', { checked: true }), upd('a', { checked: false })]
    compact(input)
    expect(input).toHaveLength(2)
    expect(input[0]).toMatchObject({ patch: { checked: true } })
  })
})

describe('touchedIds', () => {
  it('liste les articles et groupes concernés', () => {
    expect([...touchedIds([add('a'), checked(['b', 'c']), { opId: 'x', type: 'renameGroup', id: 'g', name: 'N' }])].sort())
      .toEqual(['a', 'b', 'c', 'g'])
  })
})

describe('applyOp', () => {
  const detail = (): ListDetail => ({
    list: { id: 'L', name: 'L', owner_id: 'me', invite_code: 'x', created_at: '' },
    groups: [{ id: 'g', list_id: 'L', name: 'G', position: 0, created_at: '' }],
    items: [{ id: 'a', list_id: 'L', group_id: 'g', name: 'Lait', quantity: null, checked: false, checked_at: null, position: 0, created_at: '' }],
  })
  it('ajoute, coche, supprime', () => {
    let d = applyOp(detail(), add('b', 'Pain'))
    expect(d.items.map((i) => i.name)).toEqual(['Lait', 'Pain'])
    d = applyOp(d, checked(['a']))
    expect(d.items[0]).toMatchObject({ checked: true })
    expect(d.items[0].checked_at).not.toBeNull()
    d = applyOp(d, del('a'))
    expect(d.items.map((i) => i.id)).toEqual(['b'])
  })
  it('retourne le même objet quand l\'opération ne concerne pas la liste', () => {
    const d = detail()
    expect(applyOp(d, { ...add('z'), listId: 'autre' } as Op)).toBe(d)
    expect(applyOp(d, upd('inconnu', { checked: true }))).toBe(d)
  })
  it('deleteGroup : replace les articles dans Divers ou les supprime', () => {
    const keep = applyOp(detail(), { opId: 'x', type: 'deleteGroup', id: 'g', withItems: false })
    expect(keep.groups).toEqual([]); expect(keep.items[0].group_id).toBeNull()
    expect(applyOp(detail(), { opId: 'x', type: 'deleteGroup', id: 'g', withItems: true }).items).toEqual([])
  })
  it('renameList', () => {
    expect(applyOp(detail(), { opId: 'x', type: 'renameList', id: 'L', name: 'Neuf' }).list.name).toBe('Neuf')
  })
})
