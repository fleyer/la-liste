import { isMock } from './config'
import { idbKV } from './kv'
import { createMemoryRepo } from './memoryRepo'
import { createOfflineRepo } from './offlineRepo'
import { createSupabaseRepo } from './supabaseRepo'
import type { Repo } from './repo'

// toutes les lectures/écritures passent par la couche hors ligne (instantané + file d'écritures, spec 14)
export const repo: Repo = createOfflineRepo(isMock ? createMemoryRepo() : createSupabaseRepo(), idbKV())
