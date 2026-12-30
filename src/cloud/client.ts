import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cloudConfigured, supabasePublishableKey, supabaseUrl } from './config'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  if (!cloudConfigured()) return null
  if (!client) {
    client = createClient(supabaseUrl(), supabasePublishableKey(), {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  }
  return client
}

export async function currentAccessToken(): Promise<string | null> {
  const supabase = getSupabase()
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}
