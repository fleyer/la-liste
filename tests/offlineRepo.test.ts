import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryKV, type KV } from '../src/lib/kv'
import { net } from '../src/lib/network'
import { createMemoryRepo, type MemoryRepo } from '../src/lib/memoryRepo'
import { createOfflineRepo, type OfflineRepo } from '../src/lib/offlineRepo'

let server: MemoryRepo; let kv: KV; let repo: OfflineRepo; let listId: string

beforeEach(async () => {
  const store = new Map<string, string>()
  server = createMemoryRepo({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) })
  await server.followMockLink!()
  kv = memoryKV()
  Object.assign(net, { online: true, pending: 0, syncing: false, failed: 0, lastError: '' })
  repo = createOfflineRepo(server, kv, { listen: false, retry: false })
  await repo.getUser()
  listId = (await repo.createList('Courses')).id
  await repo.fetchLists(); await repo.fetchDetail(listId) // instantanés
})
afterEach(() => repo.destroy())

const goOffline = () => { server.setOffline(true) }
async function goOnline() { server.setOffline(false); await repo.probe() }
const serverItems = async () => (await server.fetchDetail(listId))!.items

describe('offlineRepo', () => {
  it('en ligne : écrit directement, rien en attente', async () => {
    await repo.addItem(listId, 'Lait', null, null)
    expect(net.pending).toBe(0)
    expect((await serverItems()).map((i) => i.name)).toEqual(['Lait'])
  })

  it('hors ligne : lit l\'instantané, met les écritures en file et les rejoue dans l\'ordre', async () => {
    const lait = await repo.addItem(listId, 'Lait', null, null)
    goOffline()
    const pain = await repo.addItem(listId, 'Pain', '2', null)
    await repo.updateItem(lait.id, { checked: true })
    expect(net.online).toBe(false) // la lecture ci-dessous constate la coupure
    const d = (await repo.fetchDetail(listId))!
    expect(net.online).toBe(false)
    expect(d.items.map((i) => [i.name, i.checked])).toEqual([['Lait', true], ['Pain', false]])
    expect(net.pending).toBe(2)

    await goOnline()
    expect(net.online).toBe(true); expect(net.pending).toBe(0)
    const items = await serverItems()
    expect(items.map((i) => [i.name, i.checked])).toEqual([['Lait', true], ['Pain', false]])
    expect(items[1].id).toBe(pain.id) // même identifiant que celui utilisé localement
  })

  it('met à jour les compteurs de l\'accueil hors ligne', async () => {
    goOffline()
    await repo.addItem(listId, 'Lait', null, null)
    await repo.addItem(listId, 'Pain', null, null)
    const [l] = await repo.fetchLists()
    expect([l.total, l.remaining]).toEqual([2, 2])
  })

  it('groupe et article créés hors ligne arrivent liés', async () => {
    goOffline()
    const g = await repo.addGroup(listId, 'Lasagnes')
    await repo.addItem(listId, 'Pâtes', null, g.id)
    await goOnline()
    const d = (await server.fetchDetail(listId))!
    expect(d.groups.map((x) => x.id)).toEqual([g.id])
    expect(d.items[0].group_id).toBe(g.id)
  })

  it('créé puis supprimé hors ligne : rien n\'est envoyé', async () => {
    goOffline()
    const it = await repo.addItem(listId, 'Lait', null, null)
    await repo.deleteItems([it.id])
    await goOnline()
    expect(await serverItems()).toEqual([])
  })

  it('erreur définitive : opération abandonnée et signalée, la suite continue', async () => {
    goOffline()
    await repo.addItem('liste-inconnue', 'Fantôme', null, null) // refusé par le serveur (pas membre)
    await repo.addItem(listId, 'Lait', null, null)
    await goOnline()
    expect(net.failed).toBe(1)
    expect(net.pending).toBe(0)
    expect((await serverItems()).map((i) => i.name)).toEqual(['Lait'])
  })

  it('erreur réseau pendant l\'envoi : la file est conservée et reprise', async () => {
    goOffline()
    await repo.addItem(listId, 'Lait', null, null)
    await repo.probe() // serveur toujours coupé
    expect(net.online).toBe(false); expect(net.pending).toBe(1)
    await goOnline()
    expect(net.pending).toBe(0)
    expect(await serverItems()).toHaveLength(1)
  })

  it('la file survit à un redémarrage (même stockage)', async () => {
    goOffline()
    await repo.addItem(listId, 'Lait', null, null)
    repo.destroy()
    net.pending = 0
    repo = createOfflineRepo(server, kv, { listen: false, retry: false })
    await repo.getUser()
    expect(net.pending).toBe(1)
    await goOnline()
    expect(await serverItems()).toHaveLength(1)
  })

  it('actions réservées au mode connecté : refusées hors ligne', async () => {
    goOffline()
    await repo.fetchLists(); await repo.idle() // la relecture en arrière-plan constate la coupure
    await expect(repo.createList('X')).rejects.toThrow('Disponible en ligne')
    await expect(repo.regenerateCode(listId)).rejects.toThrow('Disponible en ligne')
    await expect(repo.requestEmailLogin('a@b.fr')).rejects.toThrow('hors ligne')
  })

  it('liste jamais chargée : message clair hors ligne', async () => {
    goOffline()
    await expect(repo.fetchDetail('jamais-vue')).rejects.toThrow("n'a pas été chargée")
  })

  it('un écho temps réel d\'une ligne en attente est ignoré', async () => {
    const seen: unknown[] = []
    let emit: (c?: unknown) => void = () => {}
    const fake = { ...server, subscribe: (_: string | null, cb: (c?: never) => void) => { emit = cb as typeof emit; return () => {} } }
    const r = createOfflineRepo(fake as typeof server, kv, { listen: false, retry: false })
    await r.getUser()
    const lait = await r.addItem(listId, 'Lait', null, null)
    goOffline()
    r.subscribe(listId, (c) => seen.push(c))
    await r.updateItem(lait.id, { checked: true })
    emit({ table: 'items', type: 'UPDATE', row: { id: lait.id, list_id: listId } }) // écho d'une ligne en attente : ignoré
    emit({ table: 'items', type: 'UPDATE', row: { id: 'autre', list_id: listId } })
    emit() // rechargement demandé : transmis
    expect(seen).toHaveLength(2)
    r.destroy()
  })

  it('déconnexion : instantané, file et utilisateur mémorisé sont supprimés', async () => {
    goOffline()
    await repo.addItem(listId, 'Lait', null, null)
    await repo.signOut()
    expect(await kv.keys('')).toEqual([])
    expect(net.pending).toBe(0)
  })

  it('hors ligne avec une session connue : getUser renvoie l\'utilisateur mémorisé', async () => {
    goOffline()
    await repo.fetchLists()
    const orphan = createOfflineRepo({ ...server, getUser: async () => null } as typeof server, kv, { listen: false, retry: false })
    expect((await orphan.getUser())?.id).toBe('me')
    orphan.destroy()
  })

  it('hors ligne connu : sert l\'instantané tout de suite, sans appeler le serveur', async () => {
    goOffline()
    await repo.fetchLists(); await repo.idle()
    let calls = 0
    const spy = { ...server, fetchDetail: async () => { calls++; return null }, getUser: async () => { calls++; return null } }
    const r = createOfflineRepo(spy as typeof server, kv, { listen: false, retry: false })
    await r.getUser()
    expect((await r.fetchDetail(listId))?.list.name).toBe('Courses')
    expect(calls).toBe(0)
    r.destroy()
  })

  it('serveur qui ne répond pas : l\'instantané est servi sans attendre, le délai passe en arrière-plan', async () => {
    const hang = { ...server, fetchDetail: () => new Promise<never>(() => {}) }
    const r = createOfflineRepo(hang as typeof server, kv, { listen: false, retry: false, timeout: 20 })
    await r.getUser()
    expect((await r.fetchDetail(listId))?.list.name).toBe('Courses') // immédiat, sans attendre le serveur
    expect(net.online).toBe(true)
    await r.idle() // le délai expire en arrière-plan
    expect(net.online).toBe(false)
    r.destroy()
  })

  it('en ligne : renvoie l\'instantané puis notifie les vues si le serveur a changé', async () => {
    let reloads = 0
    repo.subscribe(listId, (c) => { if (!c) reloads++ })
    await server.addItem(listId, 'Ajouté ailleurs', null, null) // un autre appareil (le mock émet aussi un événement)
    reloads = 0
    const d = (await repo.fetchDetail(listId))!
    expect(d.items).toEqual([]) // instantané d'abord
    await repo.idle()
    expect(reloads).toBe(1)
    expect((await repo.fetchDetail(listId))!.items.map((i) => i.name)).toEqual(['Ajouté ailleurs'])
    await repo.idle()
    expect(reloads).toBe(1) // plus de changement : pas de boucle de rechargement
  })

  it('après création d\'une liste, la liste d\'accueil est relue sur le réseau d\'abord', async () => {
    await repo.createList('Neuve')
    expect((await repo.fetchLists()).map((l) => l.name).sort()).toEqual(['Courses', 'Neuve'])
  })
})

describe('envoi différé (syncDelay)', () => {
  let r: OfflineRepo
  beforeEach(async () => {
    vi.useFakeTimers()
    r = createOfflineRepo(server, kv, { listen: false, retry: false, syncDelay: 1000, syncMaxWait: 3000 })
    await r.getUser()
  })
  afterEach(() => { r.destroy(); vi.useRealTimers() })

  it('groupe plusieurs écritures en un seul envoi, après le délai', async () => {
    const a = await r.addItem(listId, 'Lait', null, null)
    const b = await r.addItem(listId, 'Pain', null, null)
    await r.setChecked([a.id, b.id], true)
    expect(net.pending).toBe(3)
    expect(await serverItems()).toHaveLength(0) // rien n'est parti
    await vi.advanceTimersByTimeAsync(999)
    expect(await serverItems()).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(2)
    expect(net.pending).toBe(0)
    expect((await serverItems()).map((i) => [i.name, i.checked])).toEqual([['Lait', true], ['Pain', true]])
  })

  it('chaque écriture repousse le départ', async () => {
    const a = await r.addItem(listId, 'Lait', null, null)
    await vi.advanceTimersByTimeAsync(800)
    await r.updateItem(a.id, { checked: true })
    await vi.advanceTimersByTimeAsync(800)
    expect(net.pending).toBeGreaterThan(0)
    await vi.advanceTimersByTimeAsync(300)
    expect(net.pending).toBe(0)
  })

  it('envoie au plus tard après syncMaxWait, même si l\'utilisateur continue', async () => {
    const a = await r.addItem(listId, 'Lait', null, null)
    for (let i = 0; i < 3; i++) { await vi.advanceTimersByTimeAsync(800); await r.updateItem(a.id, { name: `Lait ${i}` }) } // t = 2,4 s : toujours repoussé
    expect(net.pending).toBeGreaterThan(0)
    await vi.advanceTimersByTimeAsync(800) // t = 3,2 s > syncMaxWait
    expect(net.pending).toBe(0)
  })
})
