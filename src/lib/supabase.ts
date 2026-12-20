import { createClient } from '@supabase/supabase-js'
import { supabaseUrl, supabaseKey } from './config'

// Le client n'est créé que si la config est présente (sinon écran de configuration).
export const supabase = createClient(
  supabaseUrl || 'http://localhost:54321',
  supabaseKey || 'missing-key',
  { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } },
)
