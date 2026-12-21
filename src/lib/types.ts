export interface AppUser { id: string; name: string; avatar_url?: string | null }
export interface List { id: string; name: string; owner_id: string; invite_code: string; created_at: string }
export interface ListSummary extends List { total: number; remaining: number; members: number }
export interface Group { id: string; list_id: string; name: string; position: number; created_at: string }
export interface Item {
  id: string; list_id: string; group_id: string | null; name: string; quantity: string | null
  checked: boolean; checked_at: string | null; position: number; created_at: string
}
export interface Member { user_id: string; display_name: string | null; avatar_url: string | null; is_owner: boolean }
export interface ListDetail { list: List; groups: Group[]; items: Item[] }
export type Filter = 'all' | 'todo'

/** Ligne modifiée, reçue du temps réel. Pour un DELETE, `row` ne contient que la clé primaire. */
export interface Change {
  table: 'lists' | 'groups' | 'items' | 'list_members'
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  row: Record<string, unknown>
}
