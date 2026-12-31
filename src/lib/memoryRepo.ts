import type { Repo } from './repo'
import { AuthFailure } from './authErrors'
import { NetworkError } from './networkError'
import type { AppUser, Group, Item, List, Member } from './types'

// Implémentation en mémoire (persistée dans localStorage) pour dev/tests e2e : VITE_MOCK=1.
interface DB {
  lists: List[]; members: { list_id: string; user_id: string }[]
  groups: Group[]; items: Item[]; session: boolean
}
const KEY = 'liste-course-mock'
const ME: AppUser = { id: 'me', name: 'Moi', avatar_url: null }
const OTHER = { id: 'alex', name: 'Alex' }
const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()

function seed(): DB {
  const lid = uid()
  return {
    session: false,
    lists: [{ id: lid, name: 'Liste de Alex', owner_id: OTHER.id, invite_code: 'demo-code', created_at: now() }],
    members: [{ list_id: lid, user_id: OTHER.id }],
    groups: [], items: [],
  }
}

export type MemoryRepo = Repo & { /** Simule une coupure réseau : les appels « serveur » échouent avec NetworkError. */ setOffline(offline: boolean): void }

export function createMemoryRepo(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): MemoryRepo {
  let offline = false
  const load = (): DB => {
    const raw = storage.getItem(KEY)
    if (raw) return JSON.parse(raw)
    const db = seed(); storage.setItem(KEY, JSON.stringify(db)); return db
  }
  const listeners = new Set<() => void>()
  // Simule le temps réel : une modification faite dans un autre onglet notifie celui-ci.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => { if (e.key === KEY) listeners.forEach((l) => l()) })
  }
  let authCbs: ((u: AppUser | null) => void)[] = []
  const mutate = <T>(fn: (db: DB) => T): T => {
    const db = load(); const r = fn(db)
    storage.setItem(KEY, JSON.stringify(db))
    listeners.forEach((l) => l()); return r
  }
  const member = (db: DB, id: string) => db.members.some((m) => m.list_id === id && m.user_id === ME.id)
  const need = (db: DB, id: string) => { if (!member(db, id)) throw new Error('forbidden') }

  const repo: Repo = {
    async getUser() { return load().session ? ME : null },
    onAuthChange(cb) { authCbs.push(cb); return () => { authCbs = authCbs.filter((c) => c !== cb) } },
    // Mock : ratelimit@test.com = limite d'envoi atteinte
    async requestEmailLogin(email) {
      if (email.startsWith('ratelimit@')) throw new AuthFailure('rate_limit')
    },
    async followMockLink() { mutate((db) => { db.session = true }); authCbs.forEach((c) => c(ME)) },
    async signOut() { mutate((db) => { db.session = false }); authCbs.forEach((c) => c(null)) },

    async fetchLists() {
      const db = load()
      return db.lists.filter((l) => member(db, l.id)).map((l) => {
        const its = db.items.filter((i) => i.list_id === l.id)
        return { ...l, total: its.length, remaining: its.filter((i) => !i.checked).length,
          members: db.members.filter((m) => m.list_id === l.id).length }
      }).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async createList(name) {
      return mutate((db) => {
        const l: List = { id: uid(), name, owner_id: ME.id, invite_code: uid().replace(/-/g, '').slice(0, 18), created_at: now() }
        db.lists.push(l); db.members.push({ list_id: l.id, user_id: ME.id }); return l
      })
    },
    async renameList(id, name) { mutate((db) => { need(db, id); db.lists.find((l) => l.id === id)!.name = name }) },
    async deleteList(id) {
      mutate((db) => {
        const l = db.lists.find((x) => x.id === id)
        if (!l || l.owner_id !== ME.id) throw new Error('forbidden')
        db.lists = db.lists.filter((x) => x.id !== id)
        db.members = db.members.filter((m) => m.list_id !== id)
        db.groups = db.groups.filter((g) => g.list_id !== id)
        db.items = db.items.filter((i) => i.list_id !== id)
      })
    },
    async fetchDetail(id) {
      const db = load(); const list = db.lists.find((l) => l.id === id)
      if (!list || !member(db, id)) return null
      return { list, groups: db.groups.filter((g) => g.list_id === id), items: db.items.filter((i) => i.list_id === id) }
    },

    async addItem(listId, name, quantity, groupId, id) {
      return mutate((db) => {
        need(db, listId)
        const existing = id ? db.items.find((i) => i.id === id) : undefined
        if (existing) throw new Error('duplicate key value violates unique constraint')
        const it: Item = { id: id ?? uid(), list_id: listId, group_id: groupId, name, quantity, checked: false,
          checked_at: null, position: 0, created_at: now() }
        db.items.push(it); return it
      })
    },
    async updateItem(id, patch) {
      mutate((db) => {
        const it = db.items.find((i) => i.id === id); if (!it) return
        need(db, it.list_id); Object.assign(it, patch)
        if ('checked' in patch) it.checked_at = patch.checked ? now() : null
      })
    },
    async setChecked(ids, checked) {
      mutate((db) => db.items.filter((i) => ids.includes(i.id)).forEach((i) => {
        need(db, i.list_id); i.checked = checked; i.checked_at = checked ? now() : null }))
    },
    async deleteItems(ids) { mutate((db) => { db.items = db.items.filter((i) => !ids.includes(i.id)) }) },

    async addGroup(listId, name, id) {
      return mutate((db) => {
        need(db, listId)
        if (id && db.groups.some((x) => x.id === id)) throw new Error('duplicate key value violates unique constraint')
        const g: Group = { id: id ?? uid(), list_id: listId, name, position: db.groups.filter((x) => x.list_id === listId).length, created_at: now() }
        db.groups.push(g); return g
      })
    },
    async renameGroup(id, name) { mutate((db) => { const g = db.groups.find((x) => x.id === id); if (g) g.name = name }) },
    async deleteGroup(id, withItems) {
      mutate((db) => {
        if (withItems) db.items = db.items.filter((i) => i.group_id !== id)
        else db.items.forEach((i) => { if (i.group_id === id) i.group_id = null })
        db.groups = db.groups.filter((g) => g.id !== id)
      })
    },

    async fetchSuggestions() {
      const db = load()
      return db.items.filter((i) => member(db, i.list_id)).sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((i) => ({ name: i.name, quantity: i.quantity }))
    },
    async joinList(code) {
      return mutate((db) => {
        const l = db.lists.find((x) => x.invite_code === code)
        if (!l) throw new Error('invalid code')
        if (!member(db, l.id)) db.members.push({ list_id: l.id, user_id: ME.id })
        return l.id
      })
    },
    async fetchMembers(listId): Promise<Member[]> {
      const db = load(); need(db, listId)
      const l = db.lists.find((x) => x.id === listId)!
      return db.members.filter((m) => m.list_id === listId).map((m) => ({
        user_id: m.user_id, display_name: m.user_id === ME.id ? ME.name : OTHER.name,
        avatar_url: null, is_owner: l.owner_id === m.user_id }))
    },
    async removeMember(listId, userId) {
      mutate((db) => { db.members = db.members.filter((m) => !(m.list_id === listId && m.user_id === userId)) })
    },
    async regenerateCode(listId) {
      return mutate((db) => {
        const l = db.lists.find((x) => x.id === listId)
        if (!l || l.owner_id !== ME.id) throw new Error('forbidden')
        l.invite_code = uid().replace(/-/g, '').slice(0, 18); return l.invite_code
      })
    },
    subscribe(_listId, cb) { listeners.add(cb); return () => { listeners.delete(cb) } },
  }

  // tout ce qui touche au « serveur » échoue hors ligne (coupure simulée, ou navigateur hors ligne : context.setOffline en e2e)
  const LOCAL = new Set(['getUser', 'onAuthChange', 'followMockLink', 'signOut', 'requestEmailLogin', 'subscribe'])
  const guarded = Object.fromEntries(Object.entries(repo).map(([name, fn]) => [name, LOCAL.has(name) ? fn
    : (...args: unknown[]) => {
      if (offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.reject(new NetworkError())
      const result = (fn as (...a: unknown[]) => Promise<unknown>)(...args)
      // latence simulée (e2e) : la réponse est figée au moment de la requête, puis retenue
      const ms = Number(typeof localStorage === 'undefined' ? 0 : localStorage.getItem('mock-latency'))
      return ms ? result.then((v) => new Promise((ok) => setTimeout(() => ok(v), ms))) : result
    }])) as unknown as Repo
  return Object.assign(guarded, { setOffline(v: boolean) { offline = v } })
}
