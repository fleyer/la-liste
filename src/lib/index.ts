import { isMock } from './config'
import { idbKV } from './kv'
import { createMemoryRepo } from './memoryRepo'
import { createOfflineRepo, type OfflineRepo } from './offlineRepo'
import { createSupabaseRepo } from './supabaseRepo'

/** Attente avant l'envoi des écritures : laisse le temps d'en faire plusieurs d'affilée (cocher plusieurs articles) avant de synchroniser. */
const SYNC_DELAY = Number(import.meta.env.VITE_SYNC_DELAY ?? 2500)

// toutes les lectures/écritures passent par la couche hors ligne (instantané + file d'écritures, spec 14)
export const repo: OfflineRepo = createOfflineRepo(isMock ? createMemoryRepo() : createSupabaseRepo(), idbKV(), { syncDelay: SYNC_DELAY })
