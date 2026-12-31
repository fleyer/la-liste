import type { Repo } from './repo'
import type { KV } from './kv'
import { net } from './network'
import { isNetworkError, NetworkError } from './networkError'
import { applyOp, applyRemote, compact, groupFromOp, itemFromOp, type LocalOp, type Op } from './outbox'
import type { AppUser, Change, Group, Item, ListDetail, ListSummary } from './types'

export interface OfflineRepo extends Repo {
  /** État affiché d'une liste, réémis à chaque changement ; `null` : la liste n'est plus accessible. */
  watchDetail(listId: string, cb: (d: ListDetail | null) => void): () => void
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

/** File d'exécution : les tâches passent une par une, dans l'ordre d'appel. */
function serial() {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(f: () => Promise<T>): Promise<T> => {
    const r = tail.then(f)
    tail = r.catch(() => {})
    return r
  }
}

/**
 * Décorateur de `Repo` : lecture depuis un instantané local en cas de coupure, écritures d'articles et de groupes
 * mises en file puis rejouées au retour du réseau (spec 14).
 * L'instantané ne contient que l'état confirmé par le serveur ; ce qui est affiché = cet état + les écritures en
 * attente rejouées par-dessus (spec 18).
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
  // écritures « en ligne seulement » en cours : affichées tout de suite, jamais mises en file
  let overlay: LocalOp[] = []
  const watchers = new Map<string, Set<(d: ListDetail | null) => void>>()
  let during: Change[] | null = null // événements temps réel reçus pendant une relecture, à réappliquer sur sa réponse
  if (!navOnline()) net.online = false

  const locked = serial() // instantané : les lectures-écritures passent une par une, sinon l'une efface l'autre
  const lane = serial() // réseau : un envoi et une relecture ne se chevauchent jamais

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
      kick() // file laissée par la session précédente
    }
  }
  async function purge() {
    const prefix = key('')
    if (prefix) for (const k of await kv.keys(prefix)) await kv.del(k)
    await kv.del('lastUser')
    queue = []; loadedFor = null; userId = null; net.pending = 0; net.failed = 0; net.lastError = ''
  }

  // ───── état confirmé (instantané) et état affiché ─────
  const local = () => [...queue, ...overlay]
  const view = (d: ListDetail) => local().reduce<ListDetail>(applyOp, d)
  const readBase = <T>(snapshotKey: string) => locked(async () => { const k = key(snapshotKey); return k ? kv.get<T>(k) : undefined })

  /** Réémet l'état affiché des listes observées. `gone` : liste que le serveur ne renvoie plus. */
  const emit = (gone?: string) => locked(async () => {
    for (const [id, cbs] of watchers) {
      const k = key(`detail:${id}`); const d = k ? await kv.get<ListDetail>(k) : undefined
      if (d) { const v = view(d); cbs.forEach((cb) => cb(v)) }
      else if (id === gone) cbs.forEach((cb) => cb(null))
    }
  })

  /** Compteurs et nom de l'accueil : mêmes règles que pour le détail. */
  async function listsView(lists: ListSummary[]) {
    if (!local().length) return lists
    return Promise.all(lists.map(async (l) => {
      const d = await readBase<ListDetail>(`detail:${l.id}`)
      if (!d) return l
      const v = view(d)
      return v === d ? l : { ...l, name: v.list.name, total: v.items.length, remaining: v.items.filter((i) => !i.checked).length }
    }))
  }

  /** Intègre à l'état confirmé une écriture acceptée par le serveur. À appeler sous `locked`. */
  async function confirm(op: LocalOp) {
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

  /** Événement temps réel : intégré à l'état confirmé. `false` : impossible, la vue doit relire. */
  async function absorb(listId: string, change: Change) {
    during?.push(change)
    const applied = await locked(async () => {
      const k = key(`detail:${listId}`); const d = k ? await kv.get<ListDetail>(k) : undefined
      if (!k || !d) return false
      await kv.set(k, applyRemote(d, change))
      return true
    })
    if (applied) await emit()
    return applied || !!during // une relecture en cours le réappliquera
  }

  /** Abandonne une requête trop lente : réseau « connecté » mais sans Internet, ou serveur injoignable. */
  const withTimeout = <T>(p: Promise<T>, ms = timeout) => new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new NetworkError('Délai dépassé')), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })

  const stale = new Set<string>() // instantanés à relire sur le réseau d'abord (après une écriture « en ligne seulement »)
  const inflight = new Map<string, Promise<void>>()

  /** Remplace l'état confirmé par la réponse du serveur. */
  async function store(snapshotKey: string, k: string, v: unknown, missed: Change[] = []) {
    return locked(async () => {
      if (k !== key(snapshotKey)) return false // déconnexion entre-temps : ne rien réécrire
      const next = v !== null && snapshotKey.startsWith('detail:') ? missed.reduce(applyRemote, v as ListDetail) : v
      const before = JSON.stringify((await kv.get(k)) ?? null)
      if (next === null) await kv.del(k); else await kv.set(k, next)
      return JSON.stringify(next) !== before
    })
  }

  /** Relit le serveur sans bloquer l'affichage ; si les données ont changé, les vues sont mises à jour. */
  function revalidate<T>(snapshotKey: string, k: string, fetch: () => Promise<T>) {
    if (inflight.has(snapshotKey)) return
    const job = lane(async () => {
      const missed: Change[] = (during = [])
      try {
        const v = await withTimeout(fetch())
        markOnline()
        if (await store(snapshotKey, k, v, missed)) {
          if (snapshotKey.startsWith('detail:')) await emit(v === null ? snapshotKey.slice('detail:'.length) : undefined)
          else notifyReload()
        }
        kick()
      } catch (e) { if (isNetworkError(e)) markOffline() }
      finally { during = null }
    }).finally(() => { inflight.delete(snapshotKey) })
    inflight.set(snapshotKey, job)
  }

  /**
   * Lecture « instantané d'abord » : s'il existe, il est renvoyé TOUT DE SUITE, sans attendre le réseau (le client Supabase
   * peut mettre longtemps à échouer : nouvelles tentatives, rafraîchissement du jeton…). En ligne, le serveur est relu en
   * arrière-plan. Sans instantané (premier chargement), on attend le réseau.
   */
  async function read<T>(snapshotKey: string, fetch: () => Promise<T>, missing: string): Promise<T> {
    const k = key(snapshotKey)
    const cached = await readBase<T>(snapshotKey)
    if (k && cached !== undefined && !stale.has(snapshotKey)) {
      if (net.online && navOnline()) revalidate(snapshotKey, k, fetch)
      return cached
    }
    const pull = async () => {
      const v = await fetch()
      markOnline(); stale.delete(snapshotKey)
      if (k) await store(snapshotKey, k, v)
      kick()
      return v
    }
    try {
      // premier chargement : rien d'affiché à contredire, inutile de retenir les envois
      return cached === undefined ? await pull() : await lane(pull)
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
  /** Envoie la première opération de la file. `false` : réseau coupé, on s'arrête. */
  async function send(): Promise<'sent' | 'failed' | 'offline' | 'empty'> {
    queue = compact(queue)
    const op = queue[0]
    if (!op) return 'empty' // tout s'annulait (créé puis supprimé…)
    try { await exec(op) }
    catch (e) {
      if (isNetworkError(e)) { markOffline(); return 'offline' }
      // erreur définitive (droits, ligne supprimée ailleurs…) : abandon, l'affichage se recalcule sans elle
      await locked(async () => { queue.shift() })
      failures.set(op.opId, e as Error); net.failed++; net.lastError = (e as Error).message
      return 'failed'
    }
    // en une fois : aucune émission ne doit voir l'opération ni absente ni encore en attente
    await locked(async () => { await confirm(op); queue.shift() })
    markOnline()
    return 'sent'
  }
  async function run() {
    net.syncing = true
    let sent = false
    try {
      while (queue.length && net.online) {
        const result = await lane(send)
        if (result === 'offline' || result === 'empty') break
        sent ||= result === 'sent'
        net.pending = queue.length
        await persistQueue()
        await emit()
      }
    } finally { net.syncing = false; net.pending = queue.length; await persistQueue() }
    await emit()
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
  /** Programme l'envoi d'une file que rien d'autre ne va envoyer. */
  function kick() { if (queue.length && net.online && !running && !flushTimer) scheduleDrain() }
  async function probe() {
    if (!navOnline()) return
    if (queue.length) { net.online = true; await drain(); return }
    const was = net.online
    try { await inner.fetchLists(); markOnline(); if (!was) notifyReload() }
    catch (e) { if (isNetworkError(e)) markOffline() }
  }

  async function enqueue(op: Op) {
    queue.push(op); net.pending = queue.length
    const shown = emit() // sans attendre le réseau
    await persistQueue(); await shown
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
    watchDetail(listId, cb) {
      const cbs = watchers.get(listId) ?? new Set()
      watchers.set(listId, cbs.add(cb))
      return () => { cbs.delete(cb); if (!cbs.size) watchers.delete(listId) }
    },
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
    fetchLists: async () => listsView(await read<ListSummary[]>('lists', () => inner.fetchLists(), 'Réseau indisponible')),
    createList: onlineOnly(async (name: string) => { const l = await inner.createList(name); stale.add('lists'); return l }),
    async renameList(id, name) {
      const op: LocalOp = { opId: opId(), type: 'renameList', id, name }
      const rename = onlineOnly(() => inner.renameList(id, name))
      overlay.push(op); await emit()
      try {
        await rename()
        stale.add('lists')
        await locked(() => confirm(op))
      } finally { overlay = overlay.filter((o) => o !== op); await emit() }
    },
    deleteList: onlineOnly(async (id: string) => { await inner.deleteList(id); stale.add('lists') }),
    async fetchDetail(id) {
      const d = await read<ListDetail | null>(`detail:${id}`, () => inner.fetchDetail(id),
        "Cette liste n'a pas été chargée, reconnectez-vous pour la consulter")
      return d && view(d)
    },
    async fetchSuggestions() {
      const history = await read('suggest', () => inner.fetchSuggestions(), 'Réseau indisponible')
      const added = queue.flatMap((o) => (o.type === 'addItem' ? [{ name: o.name, quantity: o.quantity }] : []))
      return [...added.reverse(), ...history]
    },

    // articles et groupes : mis en file hors ligne
    async addItem(listId, name, quantity, groupId, id = uuid()): Promise<Item> {
      const op = { opId: opId(), type: 'addItem' as const, id, listId, name, quantity, groupId, createdAt: new Date().toISOString() }
      await enqueue(op); return itemFromOp(op)
    },
    updateItem: (id, patch) => enqueue({ opId: opId(), type: 'updateItem', id, patch: { ...patch } }),
    async setChecked(ids, checked) { if (ids.length) await enqueue({ opId: opId(), type: 'setChecked', ids: [...ids], checked }) },
    async deleteItems(ids) { if (ids.length) await enqueue({ opId: opId(), type: 'deleteItems', ids: [...ids] }) },
    async addGroup(listId, name, id = uuid()): Promise<Group> {
      const d = await readBase<ListDetail>(`detail:${listId}`)
      const op = { opId: opId(), type: 'addGroup' as const, id, listId, name, position: d ? view(d).groups.length : 0, createdAt: new Date().toISOString() }
      await enqueue(op); return groupFromOp(op)
    },
    renameGroup: (id, name) => enqueue({ opId: opId(), type: 'renameGroup', id, name }),
    deleteGroup: (id, withItems) => enqueue({ opId: opId(), type: 'deleteGroup', id, withItems }),

    // partage : en ligne uniquement
    joinList: onlineOnly(async (code: string) => { const id = await inner.joinList(code); stale.add('lists'); return id }),
    fetchMembers: onlineOnly((listId: string) => inner.fetchMembers(listId)),
    removeMember: onlineOnly((listId: string, userId: string) => inner.removeMember(listId, userId)),
    regenerateCode: onlineOnly(async (listId: string) => {
      const code = await inner.regenerateCode(listId)
      await locked(async () => {
        const k = key(`detail:${listId}`); const d = k ? await kv.get<ListDetail>(k) : undefined
        if (k && d) await kv.set(k, { ...d, list: { ...d.list, invite_code: code } })
      })
      await emit()
      return code
    }),

    subscribe(listId, cb) {
      // les lignes reçues rejoignent l'état confirmé (les écritures en attente restent par-dessus) ;
      // la vue n'est prévenue que s'il faut relire
      const off = inner.subscribe(listId, (change) => {
        if (!change || !listId) return cb()
        // membres : droits d'accès et noms viennent du serveur (les DELETE d'autres listes sont ignorés)
        if (change.table === 'list_members') { if (change.type !== 'DELETE' || change.row.list_id === listId) cb(); return }
        void absorb(listId, change).then((ok) => { if (!ok) cb() })
      })
      const onSync = () => cb()
      reloadCbs.add(onSync)
      return () => { off(); reloadCbs.delete(onSync) }
    },
  }
}
