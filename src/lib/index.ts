import { isMock } from './config'
import { createMemoryRepo } from './memoryRepo'
import { createSupabaseRepo } from './supabaseRepo'
import type { Repo } from './repo'

export const repo: Repo = isMock ? createMemoryRepo() : createSupabaseRepo()
