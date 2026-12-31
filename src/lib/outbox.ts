import type { Change, Group, Item, List, ListDetail } from './types'

/** Modification en attente d'envoi. `opId` identifie l'opération (erreurs, dédoublonnage). */
export type Op = { opId: string } & (
  | { type: 'addItem'; id: string; listId: string; name: string; quantity: string | null; groupId: string | null; createdAt: string }
  | { type: 'updateItem'; id: string; patch: Partial<Pick<Item, 'name' | 'quantity' | 'group_id' | 'checked'>> }
  | { type: 'setChecked'; ids: string[]; checked: boolean }
  | { type: 'deleteItems'; ids: string[] }
  | { type: 'addGroup'; id: string; listId: string; name: string; position: number; createdAt: string }
  | { type: 'renameGroup'; id: string; name: string }
  | { type: 'deleteGroup'; id: string; withItems: boolean }
)
/** Appliqué à l'instantané local uniquement (jamais mis en file). */
export type LocalOp = Op | { opId: string; type: 'renameList'; id: string; name: string }

const itemIds = (op: Op): string[] =>
  op.type === 'addItem' || op.type === 'updateItem' ? [op.id] : op.type === 'setChecked' || op.type === 'deleteItems' ? op.ids : []

const MERGEABLE = ['name', 'quantity', 'group_id'] as const

/**
 * Réduit la file avant envoi (ordre conservé) :
 * - plusieurs `updateItem` sur le même article → un seul (dernière valeur gagnante) ;
 * - modification d'un article créé hors ligne → fusionnée dans sa création ;
 * - création puis suppression → rien ;
 * - modification / coche d'un article supprimé ensuite → retirée ;
 * - renommages successifs d'un groupe → un seul (ou fusionné dans sa création).
 * `deleteGroup` est une barrière : on ne fusionne jamais au-delà (il change les group_id des articles).
 */
export function compact(ops: Op[]): Op[] {
  const out: Op[] = []
  const lastTouching = (id: string) => {
    for (let i = out.length - 1; i >= 0; i--) {
      const o = out[i]
      if (o.type === 'deleteGroup') return -1
      if (itemIds(o).includes(id) || ((o.type === 'addGroup' || o.type === 'renameGroup') && o.id === id)) return i
    }
    return -1
  }
  for (const raw of ops) {
    const op = structuredClone(raw)
    if (op.type === 'updateItem') {
      const i = lastTouching(op.id); const prev = out[i]
      if (prev?.type === 'updateItem') { prev.patch = { ...prev.patch, ...op.patch }; continue }
      if (prev?.type === 'addItem') {
        const rest: typeof op.patch = {}
        for (const [k, v] of Object.entries(op.patch)) {
          if ((MERGEABLE as readonly string[]).includes(k)) {
            if (k === 'group_id') prev.groupId = v as string | null
            else (prev as Record<string, unknown>)[k] = v
          } else (rest as Record<string, unknown>)[k] = v
        }
        if (Object.keys(rest).length) out.push({ ...op, patch: rest })
        continue
      }
    } else if (op.type === 'deleteItems') {
      const remaining: string[] = []
      for (const id of op.ids) {
        const created = out.findIndex((o) => o.type === 'addItem' && o.id === id)
        if (created >= 0) { // jamais arrivé sur le serveur : on efface toute trace
          out.splice(created, 1)
          for (let i = out.length - 1; i >= 0; i--) {
            const o = out[i]
            if (o.type === 'updateItem' && o.id === id) out.splice(i, 1)
            else if (o.type === 'setChecked' || o.type === 'deleteItems') { o.ids = o.ids.filter((x) => x !== id); if (!o.ids.length) out.splice(i, 1) }
          }
          continue
        }
        for (let i = out.length - 1; i >= 0; i--) { // inutile de modifier ce qui sera supprimé
          const o = out[i]
          if (o.type === 'deleteGroup') break
          if (o.type === 'updateItem' && o.id === id) out.splice(i, 1)
          else if (o.type === 'setChecked') { o.ids = o.ids.filter((x) => x !== id); if (!o.ids.length) out.splice(i, 1) }
        }
        remaining.push(id)
      }
      if (!remaining.length) continue
      op.ids = remaining
    } else if (op.type === 'renameGroup') {
      const prev = out[lastTouching(op.id)]
      if (prev?.type === 'renameGroup' || prev?.type === 'addGroup') { prev.name = op.name; continue }
    }
    out.push(op)
  }
  return out
}

export const itemFromOp = (op: Extract<Op, { type: 'addItem' }>): Item => ({
  id: op.id, list_id: op.listId, group_id: op.groupId, name: op.name, quantity: op.quantity,
  checked: false, checked_at: null, position: 0, created_at: op.createdAt,
})
export const groupFromOp = (op: Extract<Op, { type: 'addGroup' }>): Group => ({
  id: op.id, list_id: op.listId, name: op.name, position: op.position, created_at: op.createdAt,
})

/** Applique une opération à un instantané de liste. Renvoie le même objet s'il n'est pas concerné. */
export function applyOp(d: ListDetail, op: LocalOp): ListDetail {
  const now = new Date().toISOString()
  const hasItem = (id: string) => d.items.some((i) => i.id === id)
  switch (op.type) {
    case 'addItem':
      return op.listId !== d.list.id || hasItem(op.id) ? d : { ...d, items: [...d.items, itemFromOp(op)] }
    case 'updateItem':
      if (!hasItem(op.id)) return d
      return { ...d, items: d.items.map((i) => (i.id !== op.id ? i : {
        ...i, ...op.patch, ...('checked' in op.patch ? { checked_at: op.patch.checked ? now : null } : {}) })) }
    case 'setChecked':
      if (!d.items.some((i) => op.ids.includes(i.id))) return d
      return { ...d, items: d.items.map((i) => (op.ids.includes(i.id) ? { ...i, checked: op.checked, checked_at: op.checked ? now : null } : i)) }
    case 'deleteItems':
      return d.items.some((i) => op.ids.includes(i.id)) ? { ...d, items: d.items.filter((i) => !op.ids.includes(i.id)) } : d
    case 'addGroup':
      return op.listId !== d.list.id || d.groups.some((g) => g.id === op.id) ? d : { ...d, groups: [...d.groups, groupFromOp(op)] }
    case 'renameGroup':
      return d.groups.some((g) => g.id === op.id) ? { ...d, groups: d.groups.map((g) => (g.id === op.id ? { ...g, name: op.name } : g)) } : d
    case 'deleteGroup':
      if (!d.groups.some((g) => g.id === op.id)) return d
      return { ...d, groups: d.groups.filter((g) => g.id !== op.id),
        items: op.withItems ? d.items.filter((i) => i.group_id !== op.id) : d.items.map((i) => (i.group_id === op.id ? { ...i, group_id: null } : i)) }
    case 'renameList':
      return d.list.id === op.id ? { ...d, list: { ...d.list, name: op.name } } : d
  }
}

/** Applique un événement temps réel à un instantané : la ligne reçue remplace (ou ajoute) celle de même id. */
export function applyRemote(d: ListDetail, { table, type, row }: Change): ListDetail {
  if (table === 'lists') return type !== 'DELETE' && row.id === d.list.id ? { ...d, list: row as unknown as List } : d
  if (table !== 'items' && table !== 'groups') return d
  const rows: { id: string }[] = d[table]
  if (type === 'DELETE') return rows.some((r) => r.id === row.id) ? { ...d, [table]: rows.filter((r) => r.id !== row.id) } : d
  if (row.list_id !== d.list.id) return d
  const next = row as { id: string }
  return { ...d, [table]: rows.some((r) => r.id === next.id) ? rows.map((r) => (r.id === next.id ? next : r)) : [...rows, next] }
}
