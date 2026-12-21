import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryRepo } from '@/lib/memoryRepo'
import type { Repo } from '@/lib/repo'

function storage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('memoryRepo', () => {
  let repo: Repo
  beforeEach(async () => { repo = createMemoryRepo(storage()); await repo.verifyEmailCode('moi@test.fr', '123456') })

  it('auth', async () => {
    expect(await repo.getUser()).not.toBeNull()
    await repo.signOut()
    expect(await repo.getUser()).toBeNull()
  })

  it('crée une liste et la voit avec compteurs', async () => {
    const l = await repo.createList('Courses')
    await repo.addItem(l.id, 'Lait', '1 L', null)
    const i2 = await repo.addItem(l.id, 'Pain', null, null)
    await repo.updateItem(i2.id, { checked: true })
    const s = (await repo.fetchLists()).find((x) => x.id === l.id)!
    expect([s.total, s.remaining, s.members]).toEqual([2, 1, 1])
  })

  it('supprimer un groupe garde les articles (ou les supprime)', async () => {
    const l = await repo.createList('X')
    const g = await repo.addGroup(l.id, 'Recette')
    await repo.addItem(l.id, 'Oeufs', null, g.id)
    await repo.deleteGroup(g.id, false)
    let d = (await repo.fetchDetail(l.id))!
    expect(d.groups).toHaveLength(0)
    expect(d.items[0].group_id).toBeNull()
    const g2 = await repo.addGroup(l.id, 'R2')
    await repo.addItem(l.id, 'Farine', null, g2.id)
    await repo.deleteGroup(g2.id, true)
    d = (await repo.fetchDetail(l.id))!
    expect(d.items.map((i) => i.name)).toEqual(['Oeufs'])
  })

  it('rejoindre par code', async () => {
    const before = (await repo.fetchLists()).length
    const id = await repo.joinList('demo-code')
    expect((await repo.fetchLists()).length).toBe(before + 1)
    expect((await repo.fetchDetail(id))!.list.name).toContain('Alex')
    await expect(repo.joinList('nope')).rejects.toThrow()
  })

  it('setChecked / deleteItems / notifications', async () => {
    const l = await repo.createList('N')
    let n = 0
    const off = repo.subscribe(l.id, () => n++)
    const a = await repo.addItem(l.id, 'a', null, null)
    await repo.setChecked([a.id], true)
    expect((await repo.fetchDetail(l.id))!.items[0].checked).toBe(true)
    await repo.deleteItems([a.id])
    off()
    expect(n).toBe(3)
  })

  it('seul le propriétaire supprime la liste', async () => {
    const id = await repo.joinList('demo-code')
    await expect(repo.deleteList(id)).rejects.toThrow()
  })
})
