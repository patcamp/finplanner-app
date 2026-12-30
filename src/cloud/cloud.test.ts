import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { handleChatProxy, resetRateLimit, verifySupabaseJwt } from '../assistant/proxy'
import { hostedAssistantAllowed } from './guards'
import { mergeClientBooks, shouldOfferImport } from './sync'

describe('cloud sync and auth guards', () => {
  it('keeps the newer household when the same client exists in both places', () => {
    const older = createSamplePlan()
    const newer = { ...older, updated_at: '2026-12-30T12:00:00.000Z', annual_savings: 12_000 }
    const merged = mergeClientBooks(
      { version: 3, clients: [{ id: older.household.id, plan: { ...older, updated_at: '2026-01-01T00:00:00.000Z' } }], activeClientId: older.household.id },
      { version: 3, clients: [{ id: newer.household.id, plan: newer }], activeClientId: newer.household.id },
    )
    expect(merged.clients[0]?.plan.annual_savings).toBe(12_000)
  })

  it('offers a one-time import only after sign-in', () => {
    expect(shouldOfferImport({ signedIn: true, alreadyOffered: false, localClientCount: 2 })).toBe(true)
    expect(shouldOfferImport({ signedIn: false, alreadyOffered: false, localClientCount: 2 })).toBe(false)
    expect(shouldOfferImport({ signedIn: true, alreadyOffered: true, localClientCount: 2 })).toBe(false)
  })

  it('keeps local mode open when Supabase is not configured', () => {
    expect(hostedAssistantAllowed({ cloudConfigured: false, signedIn: false, usingOwnKey: false })).toBe(true)
    expect(hostedAssistantAllowed({ cloudConfigured: true, signedIn: false, usingOwnKey: false })).toBe(false)
    expect(hostedAssistantAllowed({ cloudConfigured: true, signedIn: true, usingOwnKey: false })).toBe(true)
  })

  it('rejects the hosted proxy without a valid session', async () => {
    resetRateLimit()
    const denied = await handleChatProxy({
      ip: 'jwt',
      bodyText: JSON.stringify({ endpoint: 'https://openrouter.ai/api/v1', payload: {} }),
      requireSession: true,
      authorization: undefined,
      verifySession: async () => false,
    })
    expect(denied.status).toBe(401)

    const allowed = await handleChatProxy({
      ip: 'jwt-ok',
      bodyText: JSON.stringify({ endpoint: 'https://openrouter.ai/api/v1', payload: {} }),
      serverKey: 'server-key',
      requireSession: true,
      authorization: 'Bearer good-token',
      verifySession: async (token) => token === 'good-token',
      fetchImpl: async () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }),
    })
    expect(allowed.status).toBe(200)
  })

  it('asks Supabase whether a bearer token is a signed-in user', async () => {
    const ok = await verifySupabaseJwt(
      'Bearer abc',
      { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable' },
      async () => new Response('{}', { status: 200 }),
    )
    const bad = await verifySupabaseJwt(
      'Bearer abc',
      { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'publishable' },
      async () => new Response('{}', { status: 401 }),
    )
    expect(ok).toBe(true)
    expect(bad).toBe(false)
  })
})
