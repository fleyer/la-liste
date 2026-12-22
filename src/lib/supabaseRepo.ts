import type { Repo } from './repo'
import type { AppUser, Change, Group, Item, List, ListSummary, Member } from './types'
import { supabase } from './supabase'
import type { User } from '@supabase/supabase-js'
import { mapSupabaseAuthError } from './authErrors'
import { looksLikeNetworkFailure, NetworkError } from './networkError'

const fail = (message: string) => (looksLikeNetworkFailure(message) ? new NetworkError() : new Error(message))
const ok = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw fail(r.error.message)
  return r.data as T
}
const none = (r: { error: { message: string } | null }) => { if (r.error) throw fail(r.error.message) }

function toUser(u: User | null | undefined): AppUser | null {
  if (!u) return null
  const m = u.user_metadata ?? {}
  return { id: u.id, name: m.full_name ?? m.name ?? u.email ?? 'Utilisateur', avatar_url: m.avatar_url ?? null }
}

export function createSupabaseRepo(): Repo {
  return {
    async getUser() { return toUser((await supabase.auth.getSession()).data.session?.user) },
    onAuthChange(cb) {
      const { data } = supabase.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user)))
      return () => data.subscription.unsubscribe()
    },
    async requestEmailLogin(email) {
      const emailRedirectTo = location.origin + location.pathname
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: true } })
      if (error) throw mapSupabaseAuthError(error)
    },
    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (!error) return
      if (!looksLikeNetworkFailure(error.message)) throw new Error(error.message)
      none(await supabase.auth.signOut({ scope: 'local' })) // hors ligne : au moins fermer la session sur cet appareil
    },

    async fetchLists() {
      const lists = ok(await supabase.from('lists').select('*').order('created_at', { ascending: false })) as List[]
      if (!lists.length) return []
      const ids = lists.map((l) => l.id)
      const items = ok(await supabase.from('items').select('list_id,checked').in('list_id', ids)) as { list_id: string; checked: boolean }[]
      const members = ok(await supabase.from('list_members').select('list_id').in('list_id', ids)) as { list_id: string }[]
      return lists.map((l): ListSummary => {
        const its = items.filter((i) => i.list_id === l.id)
        return { ...l, total: its.length, remaining: its.filter((i) => !i.checked).length,
          members: members.filter((m) => m.list_id === l.id).length }
      })
    },
    async createList(name) { return ok(await supabase.from('lists').insert({ name }).select().single()) as List },
    async renameList(id, name) { none(await supabase.from('lists').update({ name }).eq('id', id)) },
    async deleteList(id) { none(await supabase.from('lists').delete().eq('id', id)) },
    async fetchDetail(id) {
      const list = ok(await supabase.from('lists').select('*').eq('id', id).maybeSingle()) as List | null
      if (!list) return null
      const [groups, items] = await Promise.all([
        supabase.from('groups').select('*').eq('list_id', id),
        supabase.from('items').select('*').eq('list_id', id),
      ])
      return { list, groups: ok(groups) as Group[], items: ok(items) as Item[] }
    },

    async addItem(listId, name, quantity, groupId, id) {
      return ok(await supabase.from('items').insert({ ...(id ? { id } : {}), list_id: listId, name, quantity, group_id: groupId }).select().single()) as Item
    },
    async updateItem(id, patch) {
      const p: Record<string, unknown> = { ...patch }
      if ('checked' in patch) p.checked_at = patch.checked ? new Date().toISOString() : null
      none(await supabase.from('items').update(p).eq('id', id))
    },
    async setChecked(ids, checked) {
      if (!ids.length) return
      none(await supabase.from('items').update({ checked, checked_at: checked ? new Date().toISOString() : null }).in('id', ids))
    },
    async deleteItems(ids) { if (ids.length) none(await supabase.from('items').delete().in('id', ids)) },

    async addGroup(listId, name, id) {
      return ok(await supabase.from('groups').insert({ ...(id ? { id } : {}), list_id: listId, name }).select().single()) as Group
    },
    async renameGroup(id, name) { none(await supabase.from('groups').update({ name }).eq('id', id)) },
    async deleteGroup(id, withItems) {
      if (withItems) none(await supabase.from('items').delete().eq('group_id', id))
      none(await supabase.from('groups').delete().eq('id', id))
    },

    async fetchSuggestions() {
      return ok(await supabase.from('items').select('name,quantity').order('created_at', { ascending: false }).limit(500)) as { name: string; quantity: string | null }[]
    },
    async joinList(code) { return ok(await supabase.rpc('join_list', { code })) as string },
    async fetchMembers(listId) { return ok(await supabase.rpc('list_members_with_profile', { lid: listId })) as Member[] },
    async removeMember(listId, userId) {
      none(await supabase.from('list_members').delete().eq('list_id', listId).eq('user_id', userId))
    },
    async regenerateCode(listId) { return ok(await supabase.rpc('regenerate_invite_code', { lid: listId })) as string },

    subscribe(listId, cb) {
      const ch = supabase.channel(`rt-${listId ?? 'home'}-${Math.random().toString(36).slice(2)}`)
      const on = (table: Change['table'], event: '*' | Change['type'], filter?: string) =>
        ch.on('postgres_changes', { event: event as '*', schema: 'public', table, ...(filter ? { filter } : {}) }, (p) => {
          const row = (p.eventType === 'DELETE' ? p.old : p.new) as Change['row']
          // accueil (compteurs agrégés) ou événement en erreur : rechargement complet
          cb(listId && !p.errors?.length ? { table, type: p.eventType, row } : undefined)
        })
      if (listId) {
        for (const table of ['items', 'groups', 'list_members'] as const) {
          on(table, 'INSERT', `list_id=eq.${listId}`)
          on(table, 'UPDATE', `list_id=eq.${listId}`)
          on(table, 'DELETE') // Supabase ne sait pas filtrer les suppressions
        }
        on('lists', 'UPDATE', `id=eq.${listId}`)
      } else {
        for (const table of ['lists', 'list_members', 'items'] as const) on(table, '*')
      }
      // après une coupure, des événements ont pu être perdus : on recharge à la reconnexion
      let joined = false
      ch.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        if (joined) cb()
        joined = true
      })
      return () => { void supabase.removeChannel(ch) }
    },
  }
}
