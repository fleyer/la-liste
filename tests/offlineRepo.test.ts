import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryKV, type KV } from '../src/lib/kv'
import { net } from '../src/lib/network'
import { createMemoryRepo, type MemoryRepo } from '../src/lib/memoryRepo'
import type { Change } from '../src/lib/types'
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

  it('un écho temps réel d\'une ligne en attente ne l\'écrase pas', async () => {
    let reloads = 0
    let emit: (c?: unknown) => void = () => {}
    const fake = { ...server, subscribe: (_: string | null, cb: (c?: never) => void) => { emit = cb as typeof emit; return () => {} } }
    const r = createOfflineRepo(fake as typeof server, kv, { listen: false, retry: false })
    await r.getUser()
    const lait = await r.addItem(listId, 'Lait', null, null)
    goOffline()
    r.subscribe(listId, () => reloads++)
    const seen: boolean[] = []
    r.watchDetail(listId, (d) => seen.push(d!.items[0].checked))
    await r.updateItem(lait.id, { checked: true })
    emit({ table: 'items', type: 'UPDATE', row: { ...lait, name: 'Lait entier' } }) // écho antérieur à la coche
    await vi.waitFor(() => expect(seen).toHaveLength(2))
    expect(seen).toEqual([true, true])
    expect((await r.fetchDetail(listId))!.items.map((i) => [i.name, i.checked])).toEqual([['Lait entier', true]])
    expect(reloads).toBe(0) // ligne intégrée sans relecture
    emit() // rechargement demandé : transmis
    expect(reloads).toBe(1)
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

  it('en ligne : renvoie l\'instantané puis met à jour les vues si le serveur a changé', async () => {
    let updates = 0
    repo.watchDetail(listId, () => updates++)
    await server.addItem(listId, 'Ajouté ailleurs', null, null) // un autre appareil
    const d = (await repo.fetchDetail(listId))!
    expect(d.items).toEqual([]) // instantané d'abord
    await repo.idle()
    expect(updates).toBe(1)
    expect((await repo.fetchDetail(listId))!.items.map((i) => i.name)).toEqual(['Ajouté ailleurs'])
    await repo.idle()
    expect(updates).toBe(1) // plus de changement : pas de boucle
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

describe('action pendant une synchro (spec 18)', () => {
  let r: OfflineRepo; let gate: Promise<void> | null; let release: () => void
  let sendGate: Promise<void> | null; let releaseSend: () => void
  let states: [string, boolean][][]; let emit: (c?: Change) => void
  const hold = () => { gate = new Promise<void>((ok) => { release = ok }) }
  const holdSend = () => { sendGate = new Promise<void>((ok) => { releaseSend = ok }) }
  const tick = () => new Promise((ok) => setTimeout(ok, 10))
  const open = () => { gate = null; release(); }
  /** Serveur dont les lectures (figées au moment de la requête) et les écritures peuvent être retenues. */
  const slow = () => ({ ...server,
    async fetchDetail(id: string) { const v = await server.fetchDetail(id); if (gate) await gate; return v },
    async fetchLists() { const v = await server.fetchLists(); if (gate) await gate; return v },
    async updateItem(id: string, p: object) { if (sendGate) await sendGate; return server.updateItem(id, p) },
    subscribe(_: string | null, cb: (c?: Change) => void) { emit = cb; return () => {} },
  }) as typeof server
  const names = (s: [string, boolean][]) => s.map(([n]) => n).sort()
  const shown = async () => (await r.fetchDetail(listId))!.items.map((i): [string, boolean] => [i.name, i.checked])
  async function start(syncDelay = 0) {
    gate = null; sendGate = null; states = []
    const lait = await server.addItem(listId, 'Lait', null, null)
    r = createOfflineRepo(slow(), kv, { listen: false, retry: false, syncDelay })
    await r.getUser()
    await r.fetchDetail(listId); await r.idle()
    r.watchDetail(listId, (d) => states.push(d!.items.map((i): [string, boolean] => [i.name, i.checked])))
    r.subscribe(listId, () => {})
    return lait
  }
  /** Ouvre la liste : relecture en cours, dont la réponse est déjà périmée. */
  async function pull() { hold(); await r.fetchDetail(listId); await tick() }
  const neverUnchecked = () => expect(states.map((s) => s.find(([n]) => n === 'Lait')![1])).not.toContain(false)
  afterEach(async () => { await r.idle(); r.destroy() })

  it('coche pendant une relecture, envoi différé : ne revient jamais en arrière', async () => {
    const lait = await start(60_000); await pull()
    await r.updateItem(lait.id, { checked: true })
    open(); await r.idle()
    expect(await shown()).toEqual([['Lait', true]])
    neverUnchecked()
    expect(net.pending).toBe(1) // la relecture n'a pas forcé l'envoi
  })

  it('envoi demandé pendant une relecture : affiché tout de suite, envoyé après', async () => {
    const lait = await start(); await pull()
    const done = r.updateItem(lait.id, { checked: true })
    await tick()
    expect(states.at(-1)).toEqual([['Lait', true]])
    expect((await serverItems())[0].checked).toBe(false)
    open(); await done; await r.idle()
    expect((await serverItems())[0].checked).toBe(true)
    neverUnchecked()
  })

  it('relecture demandée pendant un envoi : attend son acquittement', async () => {
    const lait = await start()
    holdSend()
    const done = r.updateItem(lait.id, { checked: true }); await tick()
    await r.fetchDetail(listId); await tick()
    releaseSend(); await done; await r.idle()
    expect(await shown()).toEqual([['Lait', true]])
    neverUnchecked()
  })

  it('ajout et suppression conservés, changement d\'un autre membre reçu', async () => {
    const lait = await start(); await pull()
    await server.addItem(listId, 'Ailleurs', null, null) // absent de la réponse en cours
    const done = [r.addItem(listId, 'Pain', null, null), r.deleteItems([lait.id])]
    await tick()
    expect(names(states.at(-1)!)).toEqual(['Pain'])
    open(); await Promise.all(done); await r.idle()
    await r.fetchDetail(listId); await r.idle()
    expect(names(await shown())).toEqual(['Ailleurs', 'Pain'])
    expect(states.every((s) => !names(s).includes('Lait'))).toBe(true)
  })

  it('événement temps réel reçu pendant une relecture : conservé', async () => {
    await start(); await pull()
    const pain = await server.addItem(listId, 'Pain', null, null)
    emit({ table: 'items', type: 'INSERT', row: pain as unknown as Change['row'] })
    await tick()
    open(); await r.idle()
    expect(names(states.at(-1)!)).toEqual(['Lait', 'Pain'])
    expect(states.every((s) => names(s).includes('Pain'))).toBe(true)
    await r.fetchDetail(listId)
  })

  it('deux actions simultanées : les deux présentes', async () => {
    await start(60_000)
    await Promise.all([r.addItem(listId, 'Pain', null, null), r.addItem(listId, 'Riz', null, null)])
    expect(names(await shown())).toEqual(['Lait', 'Pain', 'Riz'])
  })

  it('erreur définitive : seule l\'écriture refusée est annulée', async () => {
    const lait = await start(60_000)
    await r.updateItem(lait.id, { checked: true })
    await r.addItem(listId, '', null, 'groupe-inconnu')
    await r.addItem('liste-inconnue', 'Fantôme', null, null)
    await r.drain()
    expect(net.failed).toBe(1)
    expect(states.at(-1)![0]).toEqual(['Lait', true])
    neverUnchecked()
  })

  it('accueil : les compteurs suivent les écritures en attente et ne reviennent pas en arrière', async () => {
    const lait = await start(60_000)
    await r.fetchLists(); await r.idle()
    hold(); await r.fetchLists(); await tick()
    await r.updateItem(lait.id, { checked: true })
    expect((await r.fetchLists())[0].remaining).toBe(0)
    open(); await r.idle()
    expect((await r.fetchLists())[0].remaining).toBe(0)
  })

  it('file laissée par la session précédente : envoyée sans attendre une action', async () => {
    const lait = await start(60_000)
    await r.updateItem(lait.id, { checked: true })
    r.destroy()
    r = createOfflineRepo(server, kv, { listen: false, retry: false })
    await r.getUser()
    await vi.waitFor(() => expect(net.pending).toBe(0))
    expect((await serverItems())[0].checked).toBe(true)
  })
})
