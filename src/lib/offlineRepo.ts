import type { Repo } from './repo'
import type { KV } from './kv'
import { net } from './network'
import { isNetworkError, NetworkError } from './networkError'
import { applyOp, compact, groupFromOp, itemFromOp, touchedIds, type LocalOp, type Op } from './outbox'
import type { AppUser, Group, Item, ListDetail, ListSummary } from './types'

export interface OfflineRepo extends Repo {
  /** Envoie la file d'écritures (une opération à la fois, dans l'ordre). */
  drain(): Promise<void>
  /** Attend la fin des rafraîchissements en arrière-plan (tests). */
  idle(): Promise<void>
  /** Teste le réseau : rejoue la file, ou lit les listes s'il n'y a rien à envoyer. */
  probe(): Promise<void>
  destroy(): void
}

const uuid = () => crypto.randomUUID()
const navOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false
const DUPLICATE = /duplicate key|already exists/i // réponse perdue puis rejeu : l'écriture avait déjà abouti

/**
 * Décorateur de `Repo` : lecture depuis un instantané local en cas de coupure, écritures d'articles et de groupes
 * mises en file puis rejouées au retour du réseau (spec 14). Les stores ne voient aucune différence.
 */
export function createOfflineRepo(inner: Repo, kv: KV, opts: { listen?: boolean; retry?: boolean; timeout?: number; syncDelay?: number; syncMaxWait?: number } = {}): OfflineRepo {
  // syncDelay : attente (ms) après la dernière écriture avant l'envoi, pour grouper plusieurs actions (0 = envoi immédiat) ;
  // syncMaxWait : au plus ce délai (ms) depuis la première écriture du lot, même si l'utilisateur continue
  const { listen = true, retry = true, timeout = 4000, syncDelay = 0, syncMaxWait = 10_000 } = opts
  const authTimeout = Math.min(timeout, 1500)
  let userId: string | null = null
  let loadedFor: string | null = null
  let queue: Op[] = []
  let running: Promise<void> | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let flushTimer: ReturnType<typeof setTimeout> | null = null
  let batchStart = 0
  let delay = 1000
  const failures = new Map<string, Error>()
  const reloadCbs = new Set<() => void>()
  if (!navOnline()) net.online = false

  const key = (s: string) => (userId ? `u:${userId}:${s}` : null)
  const persistQueue = async () => { const k = key('outbox'); if (k) await kv.set(k, queue) }
  const notifyReload = () => reloadCbs.forEach((cb) => cb())

  function markOnline() { net.online = true; delay = 1000; if (timer) { clearTimeout(timer); timer = null } }
  function markOffline() {
    net.online = false
    if (!retry || timer || !navOnline()) return // navigator hors ligne : l'événement `online` prendra le relais
    timer = setTimeout(() => { timer = null; void probe() }, delay)
    delay = Math.min(delay * 2, 30_000)
  }

  async function setUser(u: AppUser | null) {
    if (!u) { userId = null; return }
    userId = u.id
    await kv.set('lastUser', u)
    if (loadedFor !== u.id) {
      queue = (await kv.get<Op[]>(key('outbox')!)) ?? []
      loadedFor = u.id; net.pending = queue.length
    }
  }
  async function purge() {
    const prefix = key('')
    if (prefix) for (const k of await kv.keys(prefix)) await kv.del(k)
    await kv.del('lastUser')
    queue = []; loadedFor = null; userId = null; net.pending = 0; net.failed = 0; net.lastError = ''
  }

  // ───── instantané local ─────
  async function patchSnapshot(op: LocalOp) {
    const prefix = key('detail:'); if (!prefix) return
    for (const k of await kv.keys(prefix)) {
      const d = await kv.get<ListDetail>(k); if (!d) continue
      const n = applyOp(d, op)
      if (n === d) continue
      await kv.set(k, n)
      const lk = key('lists'); const lists = lk ? await kv.get<ListSummary[]>(lk) : undefined
      if (lk && lists) {
        await kv.set(lk, lists.map((l) => (l.id !== n.list.id ? l : {
          ...l, name: n.list.name, total: n.items.length, remaining: n.items.filter((i) => !i.checked).length })))
      }
    }
    if (op.type === 'addItem') {
      const sk = key('suggest'); const s = sk ? await kv.get<{ name: string; quantity: string | null }[]>(sk) : undefined
      if (sk && s) await kv.set(sk, [{ name: op.name, quantity: op.quantity }, ...s])
    }
  }

  /** Abandonne une requête trop lente : réseau « connecté » mais sans Internet, ou serveur injoignable. */
  const withTimeout = <T>(p: Promise<T>, ms = timeout) => new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new NetworkError('Délai dépassé')), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })

  const stale = new Set<string>() // instantanés à relire sur le réseau d'abord (après une écriture « en ligne seulement »)
  const inflight = new Map<string, Promise<void>>()

  /** Relit le serveur sans bloquer l'affichage ; si les données ont changé, l'instantané est remplacé et les vues rechargées. */
  function revalidate<T>(snapshotKey: string, k: string, fetch: () => Promise<T>) {
    if (inflight.has(snapshotKey)) return
    const job = (async () => {
      try {
        if (queue.length) { await drain(); if (queue.length) return } // des écritures locales ne sont pas encore parties
        const v = await withTimeout(fetch())
        markOnline()
        const before = JSON.stringify((await kv.get<T>(k)) ?? null)
        if (v === null) await kv.del(k); else await kv.set(k, v)
        if (JSON.stringify(v) !== before) notifyReload()
      } catch (e) { if (isNetworkError(e)) markOffline() }
      finally { inflight.delete(snapshotKey) }
    })()
    inflight.set(snapshotKey, job)
  }

  /**
   * Lecture « instantané d'abord » : s'il existe, il est renvoyé TOUT DE SUITE, sans attendre le réseau (le client Supabase
   * peut mettre longtemps à échouer : nouvelles tentatives, rafraîchissement du jeton…). En ligne, le serveur est relu en
   * arrière-plan. Sans instantané (premier chargement), on attend le réseau.
   */
  async function read<T>(snapshotKey: string, fetch: () => Promise<T>, missing: string): Promise<T> {
    const k = key(snapshotKey)
    const cached = k ? await kv.get<T>(k) : undefined
    if (k && cached !== undefined && !stale.has(snapshotKey)) {
      if (net.online && navOnline()) revalidate(snapshotKey, k, fetch)
      return cached
    }
    if (queue.length && net.online && navOnline()) await drain() // d'abord envoyer, sinon on écraserait l'état local
    try {
      const v = await fetch()
      markOnline(); stale.delete(snapshotKey)
      if (k) { if (v === null) await kv.del(k); else await kv.set(k, v) }
      return v
    } catch (e) {
      if (!isNetworkError(e)) throw e
      markOffline()
      if (cached === undefined) throw new NetworkError(missing)
      return cached
    }
  }

  // ───── file d'écritures ─────
  async function exec(op: Op) {
    try {
      switch (op.type) {
        case 'addItem': await inner.addItem(op.listId, op.name, op.quantity, op.groupId, op.id); break
        case 'updateItem': await inner.updateItem(op.id, op.patch); break
        case 'setChecked': await inner.setChecked(op.ids, op.checked); break
        case 'deleteItems': await inner.deleteItems(op.ids); break
        case 'addGroup': await inner.addGroup(op.listId, op.name, op.id); break
        case 'renameGroup': await inner.renameGroup(op.id, op.name); break
        case 'deleteGroup': await inner.deleteGroup(op.id, op.withItems); break
      }
    } catch (e) {
      if ((op.type === 'addItem' || op.type === 'addGroup') && DUPLICATE.test((e as Error).message)) return
      throw e
    }
  }
  async function run() {
    net.syncing = true
    let sent = false
    try {
      while (queue.length && net.online) {
        queue = compact(queue)
        if (!queue.length) break // tout s'annulait (créé puis supprimé…)
        const op = queue[0]
        try { await exec(op); queue.shift(); sent = true; markOnline() }
        catch (e) {
          if (isNetworkError(e)) { markOffline(); break }
          queue.shift() // erreur définitive (droits, ligne supprimée ailleurs…) : abandon
          failures.set(op.opId, e as Error); net.failed++; net.lastError = (e as Error).message
        }
        net.pending = queue.length
        await persistQueue()
      }
    } finally { net.syncing = false; net.pending = queue.length; await persistQueue() }
    if (sent && !queue.length) notifyReload()
  }
  function drain(): Promise<void> {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null }
    return (running ??= run().finally(() => { running = null }))
  }
  /** Reporte l'envoi : chaque nouvelle écriture repousse le départ (jusqu'à `syncMaxWait` après la première du lot). */
  function scheduleDrain() {
    const now = Date.now()
    if (flushTimer) clearTimeout(flushTimer); else batchStart = now
    const wait = Math.min(syncDelay, Math.max(0, batchStart + syncMaxWait - now))
    flushTimer = setTimeout(() => { flushTimer = null; if (net.online && queue.length) void drain().finally(() => failures.clear()) }, wait)
  }
  async function probe() {
    if (!navOnline()) return
    if (queue.length) { net.online = true; await drain(); return }
    const was = net.online
    try { await inner.fetchLists(); markOnline(); if (!was) notifyReload() }
    catch (e) { if (isNetworkError(e)) markOffline() }
  }

  async function enqueue(op: Op) {
    queue.push(op); net.pending = queue.length
    await persistQueue(); await patchSnapshot(op)
    if (syncDelay > 0 && net.online) { scheduleDrain(); return } // envoi différé : les erreurs définitives passent par `net.failed`
    if (net.online) await drain()
    const err = failures.get(op.opId)
    if (err) { failures.delete(op.opId); throw err }
  }
  const opId = () => uuid()

  // opérations réservées au mode connecté : refusées tout de suite hors ligne
  const onlineOnly = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    if (!net.online || !navOnline()) throw new NetworkError('Disponible en ligne')
    try { return await f(...a) } catch (e) { if (isNetworkError(e)) markOffline(); throw e }
  }

  const onOnline = () => { void probe() }
  const onOffline = () => { net.online = false }
  const onVisible = () => {
    if (document.visibilityState === 'hidden') { if (queue.length && net.online) void drain(); return } // on quitte l'app : envoyer sans attendre
    if (queue.length || !net.online) void probe()
  }
  if (listen && typeof window !== 'undefined') {
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
  }

  return {
    drain, probe,
    async idle() { while (inflight.size) await Promise.all([...inflight.values()]) },
    destroy() {
      window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      if (timer) clearTimeout(timer)
      if (flushTimer) clearTimeout(flushTimer)
    },

    // auth
    async getUser() {
      let u: AppUser | null = null
      // hors ligne connu : inutile d'interroger le client (il tenterait de rafraîchir un jeton expiré)
      if (net.online && navOnline()) try { u = await withTimeout(inner.getUser(), authTimeout) } catch (e) { if (!isNetworkError(e)) throw e; markOffline() }
      if (!u && (!net.online || !navOnline())) u = (await kv.get<AppUser>('lastUser')) ?? null // session connue, réseau absent
      await setUser(u)
      return u
    },
    onAuthChange(cb) { return inner.onAuthChange((u) => { void setUser(u).then(() => cb(u)) }) },
    async requestEmailLogin(email) {
      if (!net.online || !navOnline()) throw new NetworkError('Connexion impossible hors ligne')
      return inner.requestEmailLogin(email)
    },
    followMockLink: inner.followMockLink?.bind(inner),
    async signOut() {
      await purge()
      try { await inner.signOut() } catch (e) { if (!isNetworkError(e)) throw e }
    },

    // listes
    fetchLists: () => read<ListSummary[]>('lists', () => inner.fetchLists(), 'Réseau indisponible'),
    createList: onlineOnly(async (name: string) => { const l = await inner.createList(name); stale.add('lists'); return l }),
    async renameList(id, name) {
      await onlineOnly(() => inner.renameList(id, name))()
      stale.add('lists')
      await patchSnapshot({ opId: opId(), type: 'renameList', id, name })
    },
    deleteList: onlineOnly(async (id: string) => { await inner.deleteList(id); stale.add('lists') }),
    fetchDetail: (id) => read<ListDetail | null>(`detail:${id}`, () => inner.fetchDetail(id),
      "Cette liste n'a pas été chargée, reconnectez-vous pour la consulter"),
    fetchSuggestions: () => read('suggest', () => inner.fetchSuggestions(), 'Réseau indisponible'),

    // articles et groupes : mis en file hors ligne
    async addItem(listId, name, quantity, groupId, id = uuid()): Promise<Item> {
      const op = { opId: opId(), type: 'addItem' as const, id, listId, name, quantity, groupId, createdAt: new Date().toISOString() }
      await enqueue(op); return itemFromOp(op)
    },
    updateItem: (id, patch) => enqueue({ opId: opId(), type: 'updateItem', id, patch: { ...patch } }),
    async setChecked(ids, checked) { if (ids.length) await enqueue({ opId: opId(), type: 'setChecked', ids: [...ids], checked }) },
    async deleteItems(ids) { if (ids.length) await enqueue({ opId: opId(), type: 'deleteItems', ids: [...ids] }) },
    async addGroup(listId, name, id = uuid()): Promise<Group> {
      const d = await kv.get<ListDetail>(key(`detail:${listId}`) ?? '')
      const op = { opId: opId(), type: 'addGroup' as const, id, listId, name, position: d?.groups.length ?? 0, createdAt: new Date().toISOString() }
      await enqueue(op); return groupFromOp(op)
    },
    renameGroup: (id, name) => enqueue({ opId: opId(), type: 'renameGroup', id, name }),
    deleteGroup: (id, withItems) => enqueue({ opId: opId(), type: 'deleteGroup', id, withItems }),

    // partage : en ligne uniquement
    joinList: onlineOnly(async (code: string) => { const id = await inner.joinList(code); stale.add('lists'); return id }),
    fetchMembers: onlineOnly((listId: string) => inner.fetchMembers(listId)),
    removeMember: onlineOnly((listId: string, userId: string) => inner.removeMember(listId, userId)),
    regenerateCode: onlineOnly((listId: string) => inner.regenerateCode(listId)),

    subscribe(listId, cb) {
      // un écho temps réel ne doit pas écraser une écriture locale pas encore envoyée
      const off = inner.subscribe(listId, (change) => {
        if (change && touchedIds(queue).has(change.row.id as string)) return
        cb(change)
      })
      const onSync = () => cb()
      reloadCbs.add(onSync)
      return () => { off(); reloadCbs.delete(onSync) }
    },
  }
}
