import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { percentile } from './percentiles'
import {
  DEFAULT_SEED,
  deterministicEndingValue,
  monteCarloSupportedSpending,
  simulatePlan,
} from './simulate'

describe('percentile', () => {
  it('interpolates between sorted values', () => {
    expect(percentile([0, 10], 0.5)).toBe(5)
    expect(percentile([4], 0.9)).toBe(4)
  })
})

describe('simulatePlan', () => {
  it('returns a ResultSummary with snapshot, drivers, cash flow, and matching path lengths', () => {
    const plan = createSamplePlan()
    const result = simulatePlan(plan, { trials: 80, seed: DEFAULT_SEED })
    const horizonAge = result.planning_horizon_age
    const currentAge = plan.household.members[0].current_age

    expect(result.assumption_snapshot.real_return).toBe(plan.assumptions.real_return)
    expect(result.key_drivers.length).toBeGreaterThanOrEqual(4)
    expect(result.trajectory).toHaveLength(horizonAge - currentAge + 1)
    expect(result.confidence_band).toHaveLength(horizonAge - currentAge + 1)
    expect(result.trajectory[0]?.portfolio_value).toBe(1_890_000)
    expect(result.behavioral_delta).toBeNull()
    expect(result.primary_outcome.length).toBeGreaterThan(0)
    expect(result.tax_basis).toBe('after_tax')
    expect(result.supported_annual_spending).toBeGreaterThan(0)
    expect(result.cash_flow.length).toBe(horizonAge - currentAge + 1)
    expect(result.primary_outcome.toLowerCase()).toContain('funded')
  })

  it('is deterministic for the same seed and inputs', () => {
    const plan = createSamplePlan()
    const first = simulatePlan(plan, { trials: 60, seed: 7, includeDrivers: false })
    const second = simulatePlan(plan, { trials: 60, seed: 7, includeDrivers: false })
    expect(second.confidence_band).toEqual(first.confidence_band)
    expect(second.median_ending_value).toBe(first.median_ending_value)
    expect(second.supported_annual_spending).toBe(first.supported_annual_spending)
  })

  it('never records a negative portfolio value', () => {
    const plan = createSamplePlan()
    plan.accounts = [
      {
        id: 'acct-small',
        name: 'Taxable',
        type: 'taxable',
        owner: 'joint',
        current_value: 50_000,
        cost_basis: 40_000,
      },
    ]
    plan.asset_buckets = [{ type: 'taxable', current_value: 50_000 }]
    plan.real_estate = []
    plan.insurance = []
    plan.liabilities = []
    plan.goals[0].annual_amount = 200_000
    const result = simulatePlan(plan, {
      trials: 40,
      seed: 11,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    for (const point of result.confidence_band) {
      expect(point.p10).toBeGreaterThanOrEqual(0)
      expect(point.p90).toBeGreaterThanOrEqual(0)
    }
    for (const point of result.trajectory) {
      expect(point.portfolio_value).toBeGreaterThanOrEqual(0)
    }
  })

  it('lowers the deterministic ending value when spending rises', () => {
    const base = createSamplePlan()
    const higherSpend = createSamplePlan()
    higherSpend.goals[0].annual_amount = 180_000
    higherSpend.spending.retirement_baseline = 180_000
    expect(deterministicEndingValue(higherSpend)).toBeLessThan(
      deterministicEndingValue(base),
    )
  })

  it('widens the ending range when volatility rises', () => {
    const calm = createSamplePlan()
    calm.assumptions.volatility = 0.06
    const wild = createSamplePlan()
    wild.assumptions.volatility = 0.22
    const calmResult = simulatePlan(calm, {
      trials: 200,
      seed: 99,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    const wildResult = simulatePlan(wild, {
      trials: 200,
      seed: 99,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    const calmWidth = calmResult.ending_range_high - calmResult.ending_range_low
    const wildWidth = wildResult.ending_range_high - wildResult.ending_range_low
    expect(wildWidth).toBeGreaterThan(calmWidth)
  })

  it('changes the real path when inflation rises because savings stay nominal', () => {
    const low = createSamplePlan()
    low.assumptions.inflation = 0.01
    const high = createSamplePlan()
    high.assumptions.inflation = 0.05
    expect(deterministicEndingValue(high)).toBeLessThan(
      deterministicEndingValue(low),
    )
  })
})

describe('Monte Carlo supported spending', () => {
  it('is not capped at $400,000 when the portfolio can support more', () => {
    const plan = createSamplePlan()
    plan.accounts = [
      {
        id: 'a1',
        name: 'Taxable',
        type: 'taxable',
        owner: 'joint',
        current_value: 4_000_000,
        cost_basis: 2_000_000,
      },
      {
        id: 'a2',
        name: 'IRA',
        type: 'traditional',
        owner: 'primary',
        current_value: 10_000_000,
      },
      {
        id: 'a3',
        name: 'Roth',
        type: 'roth',
        owner: 'joint',
        current_value: 2_000_000,
      },
    ]
    plan.goals = plan.goals.filter((goal) => goal.type === 'retirement_spending')
    const supported = monteCarloSupportedSpending(plan, { trials: 200, seed: 21 })
    expect(supported.amount).toBeGreaterThan(400_000)
    expect(supported.above_bound).toBe(false)
  })

  it('keeps the goal funded in about 90% of paths at the supported amount', () => {
    const plan = createSamplePlan()
    plan.goals = plan.goals.filter((goal) => goal.type === 'retirement_spending')
    const supported = monteCarloSupportedSpending(plan, { trials: 250, seed: 33 })
    expect(supported.amount).toBeGreaterThan(0)
    expect(supported.funded_share_at_amount).toBeGreaterThanOrEqual(0.85)
  })
})
