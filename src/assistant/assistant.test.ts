import { describe, expect, it, beforeEach } from 'vitest'
import { createHnwSamplePlan } from '../data/defaults'
import { runAssistantTurn } from './agent'
import { guardAnswer, unsourcedNumbers } from './guard'
import {
  appendAudit,
  clearChat,
  deleteMemoryItem,
  emptyMemoryBook,
  migrateMemory,
  searchMemory,
  upsertMemoryItem,
} from './memory'
import { mockChat } from './mockProvider'
import { allowRequest, handleChatProxy, resetRateLimit } from './proxy'
import { buildRedactionMap, redactText, restoreText } from './redact'
import { runTool } from './tools'
import { DEFAULT_SETTINGS } from './types'

describe('assistant grounding and privacy', () => {
  beforeEach(() => resetRateLimit())

  it('calls a tool and keeps only sourced figures', async () => {
    const plan = createHnwSamplePlan()
    const result = await runAssistantTurn({
      settings: { ...DEFAULT_SETTINGS, provider: 'practice', model: 'practice-mock', hideIdentifiers: true },
      ownKey: null,
      userText: 'Retire at 62 and move to Florida.',
      context: { clientId: plan.household.id, plan, memory: emptyMemoryBook() },
      names: [plan.household.primary_client_name],
      memoryNotes: [],
    })
    expect(result.toolsCalled).toContain('run_scenario')
    expect(result.text).toContain('computed by the plan engine')
    expect(unsourcedNumbers(result.text, result.toolPayloads)).toEqual([])
  })

  it('hedges figures that did not come from a tool', () => {
    expect(guardAnswer('The plan supports $999,999.', ['{"fundedPercent":91}'])).toContain('should not be used')
  })

  it('round-trips redacted names', () => {
    const map = buildRedactionMap(['David Voss', 'Elena Voss'])
    const redacted = redactText('David Voss and Elena Voss', map)
    expect(redacted).not.toContain('David')
    expect(restoreText(redacted, map)).toBe('David Voss and Elena Voss')
  })

  it('stores, searches, deletes, and migrates memory', () => {
    let book = emptyMemoryBook()
    book = upsertMemoryItem(book, 'client-1', {
      id: 'm1',
      kind: 'goal',
      text: 'Keep the New York life',
      approved: true,
    })
    expect(searchMemory(book, 'client-1', 'york')).toHaveLength(1)
    book = deleteMemoryItem(book, 'client-1', 'm1')
    expect(searchMemory(book, 'client-1', '')).toHaveLength(0)
    const migrated = migrateMemory({ version: 0, clients: { 'client-1': { notes: ['Worried about taxes'] } } })
    expect(migrated.clients['client-1']?.items[0]?.text).toBe('Worried about taxes')
    book = appendAudit(book, 'client-1', {
      at: '2026-12-30',
      model: 'practice-mock',
      promptSummary: 'brief',
      tools: ['get_plan_summary'],
    })
    book = clearChat(book, 'client-1')
    expect(book.clients['client-1']?.audit).toHaveLength(1)
  })

  it('rate-limits the proxy and rejects oversized requests', async () => {
    for (let i = 0; i < 20; i += 1) expect(allowRequest('1.1.1.1')).toBe(true)
    expect(allowRequest('1.1.1.1')).toBe(false)
    const oversized = await handleChatProxy({ ip: 'other', bodyText: 'x'.repeat(70_000) })
    expect(oversized.status).toBe(413)
  })

  it('retries a busy free model and falls back across the free model list', async () => {
    const calls: string[] = []
    const fetchImpl: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { model?: string; models?: string[] }
      calls.push(`${body.model}|${(body.models ?? []).join(',')}`)
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: 'temporarily rate-limited upstream' }), { status: 429 })
      }
      return new Response(JSON.stringify({ model: 'google/gemma-4-31b-it:free', choices: [{ message: { content: 'ready' } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    const result = await handleChatProxy({
      ip: 'fallback',
      serverKey: 'test-key',
      retryDelayMs: 0,
      fetchImpl,
      env: {
        OPENROUTER_MODELS:
          'z-ai/glm-5.3:free,google/gemma-4-31b-it:free,nvidia/nemotron-3.5-super-vl:free,google/gemma-4-26b-a4b-it:free',
      },
      bodyText: JSON.stringify({
        endpoint: 'https://openrouter.ai/api/v1',
        payload: { messages: [{ role: 'user', content: 'ready' }] },
      }),
    })
    expect(calls).toHaveLength(2)
    expect(calls[0]).toContain('z-ai/glm-5.3:free')
    expect(calls[0]).toContain('google/gemma-4-26b-a4b-it:free')
    expect(result.status).toBe(200)
    expect(result.body).toContain('google/gemma-4-31b-it:free')
  })

  it('returns a busy message when every retry stays rate-limited', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify({ error: 'temporarily rate-limited upstream' }), { status: 429 })
    const result = await handleChatProxy({
      ip: 'busy',
      serverKey: 'test-key',
      retryDelayMs: 0,
      fetchImpl,
      env: { OPENROUTER_MODEL: 'z-ai/glm-5.3:free' },
      bodyText: JSON.stringify({
        endpoint: 'https://openrouter.ai/api/v1',
        payload: { messages: [] },
      }),
    })
    expect(result.status).toBe(503)
    expect(result.body).toContain('practice assistant')
  })

  it('returns a setup error when no key is configured', async () => {
    const result = await handleChatProxy({
      ip: 'no-key',
      bodyText: JSON.stringify({
        endpoint: 'https://openrouter.ai/api/v1',
        payload: { model: 'z-ai/glm-5.3:free', messages: [] },
      }),
    })
    expect(result.status).toBe(503)
    expect(result.body).toContain('No model key')
  })

  it('rejects invalid tool arguments', () => {
    const plan = createHnwSamplePlan()
    expect(() =>
      runTool('get_tax_year_detail', '{"age":"soon"}', {
        clientId: plan.household.id,
        plan,
        memory: emptyMemoryBook(),
      }),
    ).toThrow()
  })

  it('computes earlier retirement, a purchase, a decline, spending, and risks in the engine', () => {
    const plan = createHnwSamplePlan()
    const context = { clientId: plan.household.id, plan, memory: emptyMemoryBook() }
    const spending = runTool('get_supported_spending', '{}', context).result as { source: string; supportedSpending: number }
    const earlier = runTool('run_earlier_retirement', '{}', context).result as { retirementAge: number; source: string }
    const purchase = runTool('run_large_purchase', '{"amount":1000000}', context).result as { fundedPercent: number; baseFundedPercent: number }
    const decline = runTool('run_market_decline', '{}', context).result as { fundedPercent: number; baseFundedPercent: number }
    const risks = runTool('get_plan_risks', '{}', context).result as { source: string; risks: unknown[]; declineFundedPercent: number }
    expect(spending.source).toBe('computed by the plan engine')
    expect(spending.supportedSpending).toBeGreaterThan(0)
    expect(earlier.source).toBe('computed by the plan engine')
    expect(earlier.retirementAge).toBe(64)
    expect(purchase.fundedPercent).toBeLessThanOrEqual(purchase.baseFundedPercent)
    expect(decline.fundedPercent).toBeLessThan(decline.baseFundedPercent)
    expect(risks.source).toBe('computed by the plan engine')
    expect(risks.declineFundedPercent).toBe(decline.fundedPercent)
    expect(risks.risks.length).toBeGreaterThan(0)
  }, 120_000)

  it('builds a combined what-if, a meeting brief, and a conservative comparison from the engine', () => {
    const plan = createHnwSamplePlan()
    const context = { clientId: plan.household.id, plan, memory: emptyMemoryBook() }
    const combined = runTool(
      'build_combined_what_if',
      JSON.stringify({ retirementAge: 58, purchaseAmount: 1_000_000 }),
      context,
    )
    const brief = runTool('build_meeting_brief', '{}', context).result as {
      source: string
      talkingPoints: string[]
      risks: unknown[]
      sensitiveAssumptions: unknown[]
    }
    const conservative = runTool('compare_conservative', '{}', context).result as {
      source: string
      fundedPercent: number
      baseFundedPercent: number
    }
    expect(combined.pending?.kind).toBe('save_scenario')
    expect((combined.result as { source: string }).source).toBe('computed by the plan engine')
    expect(brief.source).toBe('computed by the plan engine')
    expect(brief.talkingPoints.length).toBe(3)
    expect(brief.risks.length).toBeGreaterThan(0)
    expect(brief.sensitiveAssumptions.length).toBeGreaterThan(0)
    expect(conservative.source).toBe('computed by the plan engine')
    expect(conservative.fundedPercent).toBeLessThanOrEqual(conservative.baseFundedPercent)
  }, 120_000)

  it('uses the practice provider without a network call', () => {
    const response = mockChat({
      model: 'practice-mock',
      messages: [{ role: 'user', content: 'Retire at 62 and move to Florida.' }],
    })
    expect(response.toolCalls[0]?.name).toBe('run_scenario')
  })
})

const liveKey = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.OPENROUTER_API_KEY
describe.skipIf(!liveKey)('live model smoke', () => {
  it('reaches OpenRouter when a key is present', async () => {
    const response = await fetch('https://openrouter.ai/api/v1/models')
    expect(response.ok).toBe(true)
  })
})
