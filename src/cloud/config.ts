export function supabaseUrl(): string {
  return import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
}

export function supabasePublishableKey(): string {
  return import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
}

export function cloudConfigured(): boolean {
  return Boolean(supabaseUrl() && supabasePublishableKey())
}
