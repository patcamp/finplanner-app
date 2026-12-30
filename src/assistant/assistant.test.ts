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
