import type { Repo } from './repo'
import type { AppUser, Group, Item, List, ListSummary, Member } from './types'
import { supabase } from './supabase'
import type { User } from '@supabase/supabase-js'
import { mapSupabaseAuthError } from './authErrors'

const ok = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}
const none = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message) }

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
    async signIn() {
      // redirectTo = URL courante sans hash (fonctionne sous /<repo>/ et en local)
      const redirectTo = location.origin + location.pathname
      none(await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }))
    },
    async requestEmailLogin(email) {
      const emailRedirectTo = location.origin + location.pathname
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: true } })
      if (error) throw mapSupabaseAuthError(error)
    },
    async verifyEmailCode(email, code) {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) throw mapSupabaseAuthError(error)
    },
    async signOut() { none(await supabase.auth.signOut()) },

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

    async addItem(listId, name, quantity, groupId) {
      return ok(await supabase.from('items').insert({ list_id: listId, name, quantity, group_id: groupId }).select().single()) as Item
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

    async addGroup(listId, name) {
      return ok(await supabase.from('groups').insert({ list_id: listId, name }).select().single()) as Group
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
      const tables = listId ? ['items', 'groups', 'list_members'] : ['lists', 'list_members', 'items']
      for (const table of tables) {
        const filter = listId && table !== 'lists' ? { filter: `list_id=eq.${listId}` } : {}
        ch.on('postgres_changes', { event: '*', schema: 'public', table, ...filter }, () => cb())
      }
      ch.subscribe()
      return () => { void supabase.removeChannel(ch) }
    },
  }
}
