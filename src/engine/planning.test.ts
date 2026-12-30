import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan } from '../data/defaults'
import { computeAnnualTax, emptyTaxInput } from '../tax'
import { simulatePlan } from './simulate'

describe('planning actions', () => {
  it('carries charitable gifts above the AGI limit into the next year', () => {
    const first = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 50,
        wages: 100_000,
        itemize: true,
        charitableCash: 80_000,
      }),
    )
    expect(first.charitableCarryforwardOut).toBeGreaterThan(0)
    const second = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 51,
        wages: 100_000,
        itemize: true,
        charitableCarryforward: first.charitableCarryforwardOut,
      }),
    )
    expect(second.charitableAllowed).toBeGreaterThan(0)
  })

  it('changes lifetime taxes when loss harvesting, asset location, or NUA is elected', () => {
    const plan = createHnwSamplePlan()
    const base = simulatePlan(plan, {
      trials: 6,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const down = createHnwSamplePlan()
    down.assumptions.real_return = -0.08
    down.assumptions.volatility = 0
    const downBase = simulatePlan(down, {
      trials: 4,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const harvest = createHnwSamplePlan()
    harvest.assumptions.real_return = -0.08
    harvest.assumptions.volatility = 0
    harvest.tax.tax_loss_harvest = true
    const located = createHnwSamplePlan()
    located.tax.asset_location = true
    const nua = createHnwSamplePlan()
    nua.tax.nua_election = true
    const harvested = simulatePlan(harvest, {
      trials: 6,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const locatedResult = simulatePlan(located, {
      trials: 6,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const nuaResult = simulatePlan(nua, {
      trials: 6,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    expect(harvested.lifetime_taxes).not.toBe(downBase.lifetime_taxes)
    expect(locatedResult.deterministic_ending_value).not.toBe(base.deterministic_ending_value)
    expect(nuaResult.lifetime_taxes).not.toBe(base.lifetime_taxes)
  })

  it('warns when a Roth conversion starts a five-year clock before age 59 and a half', () => {
    const plan = createHnwSamplePlan()
    plan.household.members[0].current_age = 55
    plan.roth_conversion = { ...plan.roth_conversion, enabled: true, start_age: 55, end_age: 58 }
    const result = simulatePlan(plan, {
      trials: 4,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    expect(result.roth_five_year_warning).toContain('five-year clock')
  })
})
