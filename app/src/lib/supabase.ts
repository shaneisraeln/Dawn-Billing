import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy app/.env.example to app/.env.local.')
}

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true, // stay signed in on the parents' own devices
    autoRefreshToken: true,
    detectSessionInUrl: true, // needed for password-reset links
  },
})
