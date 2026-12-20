import type { AppUser, Group, Item, List, ListDetail, ListSummary, Member } from './types'

export interface Repo {
  // auth
  getUser(): Promise<AppUser | null>
  onAuthChange(cb: (u: AppUser | null) => void): () => void
  signIn(): Promise<void> // Google
  /** Envoie un e-mail contenant un code à 6 chiffres et un lien. Lève AuthFailure. */
  requestEmailLogin(email: string): Promise<void>
  /** Échange le code contre une session. Lève AuthFailure. */
  verifyEmailCode(email: string, code: string): Promise<void>
  signOut(): Promise<void>
  // lists
  fetchLists(): Promise<ListSummary[]>
  createList(name: string): Promise<List>
  renameList(id: string, name: string): Promise<void>
  deleteList(id: string): Promise<void>
  fetchDetail(id: string): Promise<ListDetail | null>
  // items
  addItem(listId: string, name: string, quantity: string | null, groupId: string | null): Promise<Item>
  updateItem(id: string, patch: Partial<Pick<Item, 'name' | 'quantity' | 'group_id' | 'checked'>>): Promise<void>
  setChecked(ids: string[], checked: boolean): Promise<void>
  deleteItems(ids: string[]): Promise<void>
  // groups
  addGroup(listId: string, name: string): Promise<Group>
  renameGroup(id: string, name: string): Promise<void>
  deleteGroup(id: string, withItems: boolean): Promise<void>
  /** Historique d'articles (plus récents d'abord) pour les suggestions. */
  fetchSuggestions(): Promise<{ name: string; quantity: string | null }[]>
  // sharing
  joinList(code: string): Promise<string>
  fetchMembers(listId: string): Promise<Member[]>
  removeMember(listId: string, userId: string): Promise<void>
  regenerateCode(listId: string): Promise<string>
  // realtime : le callback signale « quelque chose a changé » (listId null = vue d'accueil)
  subscribe(listId: string | null, cb: () => void): () => void
}
