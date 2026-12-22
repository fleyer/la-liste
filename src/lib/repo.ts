import type { AppUser, Change, Group, Item, List, ListDetail, ListSummary, Member } from './types'

export interface Repo {
  // auth
  getUser(): Promise<AppUser | null>
  onAuthChange(cb: (u: AppUser | null) => void): () => void
  /** Envoie un e-mail contenant un lien de connexion. Lève AuthFailure. */
  requestEmailLogin(email: string): Promise<void>
  /** Mode mock uniquement : simule le clic sur le lien. */
  followMockLink?(): Promise<void>
  signOut(): Promise<void>
  // lists
  fetchLists(): Promise<ListSummary[]>
  createList(name: string): Promise<List>
  renameList(id: string, name: string): Promise<void>
  deleteList(id: string): Promise<void>
  fetchDetail(id: string): Promise<ListDetail | null>
  // items
  /** `id` : identifiant généré côté client (écritures hors ligne) ; à défaut, généré par la base. */
  addItem(listId: string, name: string, quantity: string | null, groupId: string | null, id?: string): Promise<Item>
  updateItem(id: string, patch: Partial<Pick<Item, 'name' | 'quantity' | 'group_id' | 'checked'>>): Promise<void>
  setChecked(ids: string[], checked: boolean): Promise<void>
  deleteItems(ids: string[]): Promise<void>
  // groups
  addGroup(listId: string, name: string, id?: string): Promise<Group>
  renameGroup(id: string, name: string): Promise<void>
  deleteGroup(id: string, withItems: boolean): Promise<void>
  /** Historique d'articles (plus récents d'abord) pour les suggestions. */
  fetchSuggestions(): Promise<{ name: string; quantity: string | null }[]>
  // sharing
  joinList(code: string): Promise<string>
  fetchMembers(listId: string): Promise<Member[]>
  removeMember(listId: string, userId: string): Promise<void>
  regenerateCode(listId: string): Promise<string>
  // realtime : le callback reçoit la ligne modifiée, ou rien s'il faut tout recharger (listId null = vue d'accueil)
  subscribe(listId: string | null, cb: (change?: Change) => void): () => void
}
