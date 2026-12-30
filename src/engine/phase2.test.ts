import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan } from '../data/defaults'
import { clonePlan } from './scenarios'
import { buildPlanComparisons, DEFAULT_SEED, DEFAULT_TRIALS, simulatePlan } from './simulate'

const FAST = {
  trials: 40,
  seed: DEFAULT_SEED,
  includeDrivers: false,
  includeSupportedSpending: false,
  includeComparisons: false,
  includeCashFlow: true,
} as const

describe('phase 2 planning accuracy', () => {
  it('uses the headline seed and trial count for strategy and planning funded shares', () => {
    const plan = createHnwSamplePlan()
    const result = simulatePlan(plan, {
      trials: DEFAULT_TRIALS,
      seed: DEFAULT_SEED,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: true,
    })
    const current = result.withdrawal_comparison.find((row) => row.id === plan.withdrawals.strategy)
    const planningBase = result.planning_comparison.find((row) => row.id === 'planning-base')
    expect(result.trials).toBe(DEFAULT_TRIALS)
    expect(result.seed).toBe(DEFAULT_SEED)
    expect(current?.funded_share).toBe(result.success_rate)
    expect(planningBase?.funded_share).toBe(result.success_rate)

    const aligned = buildPlanComparisons(plan, DEFAULT_SEED, 40, result.success_rate)
    const currentAligned = aligned.withdrawal.find((row) => row.id === plan.withdrawals.strategy)
    const planningAligned = aligned.planning.find((row) => row.id === 'planning-base')
    expect(currentAligned?.funded_share).toBe(result.success_rate)
    expect(planningAligned?.funded_share).toBe(result.success_rate)
  }, 120_000)

  it('keeps the portfolio return constant when asset location is on', () => {
    const plan = createHnwSamplePlan()
    plan.assumptions.volatility = 0
    const located = clonePlan(plan)
    located.tax.asset_location = true
    const base = simulatePlan(plan, FAST)
    const placed = simulatePlan(located, FAST)
    expect(placed.deterministic_ending_value).toBeGreaterThan(base.deterministic_ending_value * 0.99)
    expect(placed.lifetime_taxes).not.toBe(base.lifetime_taxes)
  })

  it('uses the stored employer-stock value for NUA instead of five times basis', () => {
    const stored = createHnwSamplePlan()
    stored.tax.nua_election = true
    const invented = createHnwSamplePlan()
    invented.tax.nua_election = true
    const account = invented.accounts.find((item) => item.employer_stock_basis)
    if (account) {
      account.employer_stock_value = (account.employer_stock_basis ?? 0) * 5
    }
    const storedResult = simulatePlan(stored, FAST)
    const inventedResult = simulatePlan(invented, FAST)
    expect(storedResult.lifetime_taxes).not.toBe(inventedResult.lifetime_taxes)

    const missing = createHnwSamplePlan()
    missing.tax.nua_election = true
    const missingAccount = missing.accounts.find((item) => item.employer_stock_basis)
    if (missingAccount) delete missingAccount.employer_stock_value
    const missingResult = simulatePlan(missing, FAST)
    expect(missingResult.lifetime_taxes).not.toBe(inventedResult.lifetime_taxes)
  })

  it('measures tax-loss harvesting on paths that include down years', () => {
    const plan = createHnwSamplePlan()
    plan.assumptions.real_return = 0.05
    plan.assumptions.volatility = 0.15
    const base = simulatePlan(plan, { ...FAST, includeComparisons: true })
    const harvest = base.planning_comparison.find((row) => row.id === 'tlh')
    const current = base.planning_comparison.find((row) => row.id === 'planning-base')
    expect(harvest?.lifetime_taxes).not.toBe(current?.lifetime_taxes)

    const straight = simulatePlan(plan, FAST)
    const harvested = clonePlan(plan)
    harvested.tax.tax_loss_harvest = true
    const straightHarvest = simulatePlan(harvested, FAST)
    expect(straightHarvest.lifetime_taxes).toBe(straight.lifetime_taxes)
  })
})
