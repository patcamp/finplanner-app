import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { percentile } from './percentiles'
import {
  DEFAULT_SEED,
  deterministicEndingValue,
  simulatePlan,
} from './simulate'

describe('percentile', () => {
  it('interpolates between sorted values', () => {
    expect(percentile([0, 10], 0.5)).toBe(5)
    expect(percentile([4], 0.9)).toBe(4)
  })
})

describe('simulatePlan', () => {
  it('returns a ResultSummary with snapshot, drivers, and matching path lengths', () => {
    const plan = createSamplePlan()
    const result = simulatePlan(plan, { trials: 80, seed: DEFAULT_SEED })
    const horizon =
      plan.assumptions.longevity_default -
      plan.household.members[0].current_age

    expect(result.assumption_snapshot).toEqual(plan.assumptions)
    expect(result.key_drivers.length).toBeGreaterThanOrEqual(4)
    expect(result.trajectory).toHaveLength(horizon + 1)
    expect(result.confidence_band).toHaveLength(horizon + 1)
    expect(result.trajectory[0]?.portfolio_value).toBe(1_800_000)
    expect(result.behavioral_delta).toBeNull()
    expect(result.primary_outcome.length).toBeGreaterThan(0)
    expect(result.tax_basis).toBe('before_tax')
    expect(result.planning_horizon_age).toBe(plan.assumptions.longevity_default)
    expect(result.supported_annual_spending).toBeGreaterThan(0)
  })

  it('is deterministic for the same seed and inputs', () => {
    const plan = createSamplePlan()
    const first = simulatePlan(plan, { trials: 60, seed: 7 })
    const second = simulatePlan(plan, { trials: 60, seed: 7 })
    expect(second.confidence_band).toEqual(first.confidence_band)
    expect(second.median_ending_value).toBe(first.median_ending_value)
  })

  it('never records a negative portfolio value', () => {
    const plan = createSamplePlan()
    plan.asset_buckets = [{ type: 'taxable', current_value: 50_000 }]
    plan.goals[0].annual_amount = 200_000
    const result = simulatePlan(plan, { trials: 40, seed: 11 })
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
    const calmResult = simulatePlan(calm, { trials: 200, seed: 99 })
    const wildResult = simulatePlan(wild, { trials: 200, seed: 99 })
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
