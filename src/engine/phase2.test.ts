import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan } from '../data/defaults'
import { applyOverrides, clonePlan, findScenario } from './scenarios'
import {
  buildPlanComparisons,
  DEFAULT_SEED,
  DEFAULT_TRIALS,
  medianPathMetrics,
  simulatePlan,
} from './simulate'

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

  it('keeps a proportional withdrawal path funded when assets remain', () => {
    const plan = createHnwSamplePlan()
    plan.withdrawals.strategy = 'proportional'
    const result = simulatePlan(plan, { ...FAST, trials: 40 })
    expect(result.deterministic_ending_value).toBeGreaterThan(1_000_000)
    expect(result.lifetime_taxes).toBeGreaterThan(2_000_000)
    expect(result.cash_flow[1]?.ending_balance ?? 0).toBeGreaterThan(1_000_000)
  })

  it('uses one current-plan baseline across strategy tables', () => {
    const plan = createHnwSamplePlan()
    const result = simulatePlan(plan, {
      ...FAST,
      trials: 40,
      includeComparisons: true,
    })
    const withdrawal = result.withdrawal_comparison.find((row) => row.id === plan.withdrawals.strategy)
    const roth = result.roth_comparison.find((row) =>
      plan.roth_conversion.enabled ? row.id === 'roth' : row.id === 'no-roth',
    )
    const planning = result.planning_comparison.find((row) => row.id === 'planning-base')
    expect(withdrawal?.name.startsWith('Current plan')).toBe(true)
    expect(roth?.name.startsWith('Current plan')).toBe(true)
    expect(planning?.name.startsWith('Current plan')).toBe(true)
    expect(withdrawal?.lifetime_taxes).toBe(roth?.lifetime_taxes)
    expect(withdrawal?.lifetime_taxes).toBe(planning?.lifetime_taxes)
    expect(withdrawal?.lifetime_taxes).toBe(result.median_lifetime_taxes)
    expect(withdrawal?.ending_after_tax_wealth).toBe(roth?.ending_after_tax_wealth)
    expect(withdrawal?.ending_after_tax_wealth).toBe(planning?.ending_after_tax_wealth)
    expect(withdrawal?.ending_after_tax_wealth).toBe(result.median_path_ending)
    expect(withdrawal?.funded_share).toBe(roth?.funded_share)
    expect(withdrawal?.funded_share).toBe(planning?.funded_share)
    expect(withdrawal?.after_tax_estate_to_heirs).toBe(roth?.after_tax_estate_to_heirs)
    expect(withdrawal?.after_tax_estate_to_heirs).toBe(planning?.after_tax_estate_to_heirs)
    expect(withdrawal?.after_tax_estate_to_heirs).toBe(result.median_heirs)
    const proportional = result.withdrawal_comparison.find((row) => row.id === 'proportional')
    expect(proportional?.ending_after_tax_wealth ?? 0).toBeGreaterThan(1_000_000)
    expect(proportional?.lifetime_taxes ?? 0).toBeGreaterThan(2_000_000)
  }, 60_000)

  it('applies comparison what-ifs and reads a missing scenario from the defaults', () => {
    const plan = createHnwSamplePlan()
    plan.scenarios = plan.scenarios.filter((scenario) => scenario.id !== 'scenario-drop-25')
    const drop = findScenario(plan, 'scenario-drop-25')
    expect(drop.overrides.opening_drawdown).toBe(0.25)

    const applied = applyOverrides(plan, {
      opening_drawdown: 0.25,
      purchase_amount: 1_000_000,
      purchase_age: 68,
      roth_conversion_enabled: false,
    })
    expect(applied.assumptions.opening_drawdown).toBe(0.25)
    expect(applied.roth_conversion.enabled).toBe(false)
    expect(applied.goals.some((goal) => goal.annual_amount === 1_000_000 && goal.start_age === 68)).toBe(true)

    const base = simulatePlan(plan, FAST)
    const dropped = simulatePlan(applied, FAST)
    expect(dropped.deterministic_ending_value).toBeLessThan(base.deterministic_ending_value)
    expect(medianPathMetrics(plan, []).ending_after_tax_wealth).toBe(0)
    expect(
      medianPathMetrics(plan, [{ values: [100, 80], lifetimeTaxes: 12 }]).lifetime_taxes,
    ).toBe(12)
  })
})
