import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan, createSamplePlan } from '../data/defaults'
import { newYorkEstateTax, computeEstateTax, householdFederalExemption } from './estate'
import { DEFAULT_ESTATE } from './migrate'
import { migratePlanShape } from './migrate'
import { normalizePlan, importClientBook } from '../state/persistence'
import {
  computeTax,
  irmaaAnnualSurcharge,
  longTermCapitalGainsTax,
  niitTax,
  qcdAllowed,
  requiredMinimumDistribution,
  rmdStartAge,
  taxOnOrdinaryBrackets,
} from './tax'
import { withdrawFromSleeves, sleevesFromPlan } from './withdrawals'
import { deterministicEndingValue, simulatePlan } from './simulate'

describe('tax calculations', () => {
  it('applies 2026 married ordinary brackets', () => {
    expect(taxOnOrdinaryBrackets(24_800, 'married_joint')).toBeCloseTo(2_480, 0)
    expect(taxOnOrdinaryBrackets(100_800, 'married_joint')).toBeCloseTo(11_600, 0)
  })

  it('stacks long-term capital gains on ordinary taxable income', () => {
    const tax = longTermCapitalGainsTax(80_000, 40_000, 'married_joint')
    expect(tax).toBeCloseTo(21_100 * 0.15, 0)
  })

  it('applies the 3.8% NIIT above the married threshold', () => {
    expect(niitTax(300_000, 40_000, 'married_joint')).toBeCloseTo(40_000 * 0.038, 5)
    expect(niitTax(240_000, 40_000, 'married_joint')).toBe(0)
  })

  it('uses SECURE 2.0 RMD ages', () => {
    expect(rmdStartAge(1959)).toBe(73)
    expect(rmdStartAge(1960)).toBe(75)
    expect(requiredMinimumDistribution(265_000, 73, 1955)).toBeCloseTo(10_000, 0)
    expect(requiredMinimumDistribution(265_000, 74, 1962)).toBe(0)
  })

  it('applies 2026 IRMAA tiers', () => {
    expect(irmaaAnnualSurcharge(218_000, 'married_joint', 2)).toBe(0)
    expect(irmaaAnnualSurcharge(220_000, 'married_joint', 2)).toBeCloseTo((81.2 + 14.5) * 12 * 2, 5)
  })

  it('computes a full tax bill with Social Security and state tax', () => {
    const result = computeTax({
      filing: 'married_joint',
      age: 70,
      partnerAge: 68,
      wages: 0,
      pension: 20_000,
      socialSecurity: 40_000,
      otherOrdinary: 0,
      iraDistributions: 80_000,
      rothConversions: 0,
      qcd: 0,
      longTermGains: 10_000,
      stateOrdinaryRate: 0.109,
      stateLtcgRate: 0.109,
      medicarePeople: 2,
    })
    expect(result.taxableSocialSecurity).toBeGreaterThan(0)
    expect(result.totalTax).toBeGreaterThan(result.federalOrdinary)
    expect(result.stateTax).toBeGreaterThan(0)
  })
})

describe('withdrawals, Roth, QCD, and concentrated stock', () => {
  it('draws taxable before deferred under the conventional order', () => {
    const plan = createSamplePlan()
    const sleeves = sleevesFromPlan(plan)
    const drawn = withdrawFromSleeves(sleeves, 50_000, 'conventional')
    expect(drawn.taxableTaken).toBeGreaterThan(0)
    expect(drawn.traditionalTaken).toBe(0)
  })

  it('lets a QCD offset a required distribution after 70½', () => {
    expect(qcdAllowed(70, 20_000, 100_000)).toBe(0)
    expect(qcdAllowed(71, 20_000, 100_000)).toBe(20_000)
    const plan = createSamplePlan()
    plan.charitable.qcd_annual = 15_000
    plan.household.members[0].current_age = 72
    plan.household.members[0].birth_year = 1954
    const result = simulatePlan(plan, {
      trials: 20,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const row = result.cash_flow.find((item) => item.age === 73)
    expect(row?.qcd ?? 0).toBeGreaterThan(0)
  })

  it('compares Roth conversions with no conversions', () => {
    const plan = createHnwSamplePlan()
    const result = simulatePlan(plan, {
      trials: 30,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: true,
    })
    expect(result.roth_comparison).toHaveLength(2)
    expect(result.withdrawal_comparison.length).toBeGreaterThanOrEqual(3)
  })

  it('taxes concentrated stock sales on the diversification schedule', () => {
    const plan = createHnwSamplePlan()
    const hold = createHnwSamplePlan()
    hold.concentrated_positions = hold.concentrated_positions.map((item) => ({
      ...item,
      diversify_years: 0,
    }))
    expect(deterministicEndingValue(plan)).not.toBe(deterministicEndingValue(hold))
    const result = simulatePlan(plan, {
      trials: 20,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    expect(result.cash_flow.some((row) => row.realized_gains > 0)).toBe(true)
  })
})

describe('estate tax', () => {
  it('uses portability to double the federal exemption', () => {
    const withPortability = householdFederalExemption(
      { ...DEFAULT_ESTATE, portability: true },
      true,
      0,
      0.025,
    )
    const without = householdFederalExemption(
      { ...DEFAULT_ESTATE, portability: false },
      true,
      0,
      0.025,
    )
    expect(withPortability).toBe(30_000_000)
    expect(without).toBe(15_000_000)
  })

  it('applies the New York cliff above 105% of the exemption', () => {
    const under = newYorkEstateTax(7_350_000)
    const overCliff = newYorkEstateTax(8_000_000)
    expect(under.tax).toBe(0)
    expect(overCliff.cliffApplied).toBe(true)
    expect(overCliff.tax).toBeGreaterThan(0)
    const taxed = computeEstateTax({
      taxableEstate: 24_000_000,
      settings: { ...DEFAULT_ESTATE, state_estate_tax: 'ny', portability: true },
      married: true,
      yearsFromNow: 0,
      inflation: 0,
    })
    expect(taxed.nyCliffApplied).toBe(true)
    expect(taxed.stateTax).toBeGreaterThan(0)
  })
})

describe('data migration', () => {
  it('turns old tax buckets into owned accounts', () => {
    const legacy = createSamplePlan()
    const raw = {
      ...legacy,
      accounts: undefined,
      asset_buckets: [
        { type: 'taxable', current_value: 100_000 },
        { type: 'tax_deferred', current_value: 200_000 },
        { type: 'tax_free', current_value: 50_000 },
      ],
    }
    const migrated = migratePlanShape(raw as unknown as typeof legacy)
    expect(migrated.accounts.length).toBe(3)
    expect(migrated.accounts.some((account) => account.type === 'traditional')).toBe(true)
    expect(migrated.tax.display_basis).toBe('after_tax')
  })

  it('imports a version 2 book and fills the new fields', () => {
    const plan = createSamplePlan()
    const imported = importClientBook(
      JSON.stringify({
        version: 2,
        clients: [{ id: plan.household.id, plan: { ...plan, accounts: undefined } }],
        activeClientId: plan.household.id,
      }),
    )
    expect(imported.clients[0]?.plan.accounts.length).toBeGreaterThan(0)
    expect(normalizePlan(plan).estate.federal_exemption_per_person).toBe(15_000_000)
  })
})
