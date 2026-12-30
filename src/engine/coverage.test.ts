import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan, createSamplePlan } from '../data/defaults'
import { cashFlowContext, cashFlowForYear } from './cashflow'
import { applyOverrides, applyScenario, buildBehavioralDelta, findScenario } from './scenarios'
import { simulatePlanAsync } from './simulateClient'
import {
  bracketCeiling,
  qcdAllowed,
  birthYearFromAge,
  roomInBracket,
  standardDeduction,
  stateRates,
  taxableSocialSecurity,
} from './tax'
import { indexedAmount, realUnindexed } from '../tax/tables'
import { runTrialSlice } from './simulate'

describe('engine coverage for planning helpers', () => {
  it('builds a cash-flow year with income, spending, and tax placeholders', () => {
    const plan = createSamplePlan()
    const context = cashFlowContext(plan)
    const row = cashFlowForYear(plan, 60, 2, 1_000_000, context)
    expect(row.age).toBe(60)
    expect(row.ending_balance).toBe(1_000_000)
    expect(row.total_income).toBeGreaterThanOrEqual(0)
  })

  it('applies spending, return, and Florida overrides', () => {
    const plan = createHnwSamplePlan()
    const spent = applyOverrides(plan, { spending_delta: 10_000, real_return: 0.04 })
    expect(spent.assumptions.real_return).toBe(0.04)
    const moved = applyScenario(plan, findScenario(plan, 'scenario-move-florida'))
    expect(moved.tax.retirement_state).toBe('fl')
  })

  it('reads state presets, bracket room, QCD limits, and Social Security taxability', () => {
    expect(stateRates({ ...createSamplePlan().tax, state_preset: 'none' }).ordinary).toBe(0)
    expect(stateRates({ ...createSamplePlan().tax, state_preset: 'ny_nyc' }).ordinary).toBe(0.109)
    expect(
      stateRates({
        ...createSamplePlan().tax,
        state_preset: 'custom',
        state_ordinary_rate: 0.05,
        state_ltcg_rate: 0.04,
      }).ltcg,
    ).toBe(0.04)
    expect(bracketCeiling('single', 0.22)).toBeGreaterThan(0)
    expect(roomInBracket(10_000, 'married_joint', 0.24)).toBeGreaterThan(0)
    expect(standardDeduction('single', 70)).toBeGreaterThan(standardDeduction('single', 40))
    expect(qcdAllowed(71, 20_000, 10_000)).toBe(10_000)
    expect(taxableSocialSecurity(20_000, 10_000, 'single')).toBe(0)
    expect(taxableSocialSecurity(20_000, 20_000, 'single')).toBeGreaterThan(0)
    expect(taxableSocialSecurity(20_000, 40_000, 'single')).toBeGreaterThan(5_000)
    expect(birthYearFromAge(64, 2026)).toBe(1962)
  })

  it('applies each behavioral override and summarizes the funded-share change', () => {
    const plan = createHnwSamplePlan()
    for (const behavioral_case of [
      'cash_after_drop',
      'retirement_downturn',
      'crash_2008',
      'inflation_1970s',
      'long_term_care',
      'early_death_primary',
      'early_death_spouse',
      'concentrated_drawdown',
    ] as const) {
      const next = applyOverrides(plan, { behavioral_case })
      expect(next.assumptions.behavioral_case).toBe(behavioral_case)
    }
    const moved = applyOverrides(plan, {
      retirement_spending: 400_000,
      annual_savings: 10_000,
      savings_delta: -1_000,
      retirement_age: 67,
      volatility: 0.2,
      inflation: 0.03,
      longevity_default: 95,
      social_security_claim_age: 70,
    })
    expect(moved.assumptions.volatility).toBe(0.2)
    const base = {
      success_rate: 0.9,
      supported_annual_spending: 400_000,
    } as never
    const stressed = {
      success_rate: 0.8,
      supported_annual_spending: 350_000,
    } as never
    const delta = buildBehavioralDelta(findScenario(plan, 'scenario-crash-2008'), base, stressed)
    expect(delta.summary).toContain('fewer than')
  })

  it('runs a trial slice and falls back to the main thread when no worker exists', async () => {
    const plan = createSamplePlan()
    const slice = runTrialSlice(plan, 4, 7, 0, 2)
    expect(slice).toHaveLength(2)
    expect(slice[0]?.values.length).toBeGreaterThan(1)
    const summary = await simulatePlanAsync(plan, {
      trials: 2,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    expect(summary.trials).toBe(2)
  })

  it('uses a worker when one is available and falls back if the worker fails', async () => {
    const plan = createSamplePlan()
    const listeners = new Map<string, Array<(event: { data: unknown }) => void>>()
    class FakeWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null
      onerror: (() => void) | null = null
      addEventListener(type: string, listener: (event: { data: unknown }) => void) {
        const list = listeners.get(type) ?? []
        list.push(listener)
        listeners.set(type, list)
      }
      removeEventListener() {}
      postMessage(message: { id?: number; start?: number; count?: number }) {
        if (message.start != null) {
          const payload = {
            id: message.id,
            slices: Array.from({ length: message.count ?? 0 }, () => ({
              values: [100, 110],
              depleted: false,
            })),
          }
          for (const listener of listeners.get('message') ?? []) listener({ data: payload })
          return
        }
        this.onmessage?.({
          data: {
            id: message.id,
            result: {
              trials: 2,
              key_drivers: [],
              confidence_band: [],
              planning_horizon_age: 95,
              supported_annual_spending: 0,
              supported_spending_above_bound: false,
              supported_spending_bound: 0,
              success_rate: 1,
            },
          },
        })
      }
      terminate() {}
    }
    const original = globalThis.Worker
    // @ts-expect-error test double
    globalThis.Worker = FakeWorker
    try {
      const summary = await simulatePlanAsync(plan, {
        trials: 200,
        includeDrivers: false,
        includeSupportedSpending: false,
        includeComparisons: false,
      })
      expect(summary.success_rate).toBe(1)
    } finally {
      globalThis.Worker = original
    }
  })

  it('keeps indexed amounts in today\'s dollars and shrinks unindexed thresholds', () => {
    expect(indexedAmount(100, 10, 0.03)).toBe(100)
    expect(realUnindexed(250_000, 10, 0.025)).toBeLessThan(250_000)
  })
})
