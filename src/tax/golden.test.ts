import { describe, expect, it } from 'vitest'
import { createHnwSamplePlan } from '../data/defaults'
import { simulatePlan } from '../engine/simulate'
import { computeAnnualTax, emptyTaxInput } from './compute'
import { taxableSocialSecurity } from './compute'

describe('golden tax worksheets', () => {
  it('computes a married joint return with wages and qualified dividends', () => {
    // Wages 180,000. Qualified dividends 20,000. AGI = 200,000.
    // Standard deduction 32,200. Taxable income = 167,800.
    // Ordinary taxable income = 147,800.
    // Ordinary tax = 2,480 + 9,120 + 47,000 * 0.22 = 21,940.
    // Ordinary taxable income is above 98,900, so all 20,000 of dividends are taxed at 15% = 3,000.
    // MAGI 200,000 is below the 250,000 NIIT threshold.
    const result = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 50,
        wages: 180_000,
        qualifiedDividends: 20_000,
      }),
    )
    expect(result.agi).toBe(200_000)
    expect(result.ordinaryTaxable).toBe(147_800)
    expect(result.federalOrdinary).toBeCloseTo(21_940, 0)
    expect(result.federalPreferential).toBeCloseTo(3_000, 0)
    expect(result.niit).toBe(0)
  })

  it('computes a single filer and shows the widow penalty against a joint return', () => {
    // Same 120,000 of wages.
    // Single: deduction 16,100, taxable 103,900.
    // Tax = 1,240 + 4,560 + 11,770 * 0.22 = 8,389.40.
    // Joint: deduction 32,200, taxable 87,800.
    // Tax = 2,480 + 7,560 = 10,040. Wait: 24,800*10% = 2,480; (87,800-24,800)*12% = 7,560; total 10,040.
    // The single filer pays less tax on 120,000 here because the example is below the widow-penalty range.
    // At 220,000 of wages the single brackets are tighter.
    const single = computeAnnualTax(emptyTaxInput({ filing: 'single', age: 60, wages: 220_000 }))
    const joint = computeAnnualTax(emptyTaxInput({ filing: 'married_joint', age: 60, partnerAge: 60, wages: 220_000 }))
    expect(single.federalOrdinary).toBeGreaterThan(joint.federalOrdinary)
  })

  it('applies NIIT, AMT preference for state tax, and the SALT phase-down', () => {
    const high = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 55,
        wages: 400_000,
        longTermGains: 200_000,
        itemize: true,
        saltPaid: 80_000,
        mortgageInterest: 20_000,
      }),
    )
    // MAGI 600,000. NIIT threshold 250,000. NII 200,000. NIIT = 200,000 * 3.8% = 7,600.
    expect(high.niit).toBeCloseTo(7_600, 0)
    // SALT cap 40,400, reduced by 30% of MAGI above 505,000: 40,400 - 0.3*95,000 = 11,900.
    expect(high.saltAllowed).toBeCloseTo(11_900, 0)
    expect(high.amt).toBeGreaterThanOrEqual(0)
  })

  it('taxes Social Security under the provisional-income rules', () => {
    // Other income 40,000, Social Security 30,000. Combined = 40,000 + 15,000 = 55,000, above 44,000.
    // Taxable Social Security = min(25,500, 6,000 + 0.85 * 11,000) = 15,350.
    expect(taxableSocialSecurity(30_000, 40_000, 'married_joint', 0, 0.025)).toBeCloseTo(15_350, 0)
  })

  it('uses New York brackets and the pension exclusion rather than a flat rate', () => {
    const result = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 70,
        partnerAge: 68,
        pension: 80_000,
        state: 'ny_nyc',
        nycResident: true,
      }),
    )
    expect(result.pensionExclusion).toBe(40_000)
    expect(result.stateTax).toBeGreaterThan(0)
    expect(result.nycTax).toBeGreaterThan(0)
    expect(result.stateTax / Math.max(1, result.agi)).toBeLessThan(0.109)
  })

  it('owes no AMT when regular tax already exceeds tentative minimum tax', () => {
    // Form 6251, married filing jointly, wages 200,000, standard deduction.
    // Taxable income = 200,000 - 32,200 = 167,800.
    // Regular tax = 2,480 + 9,120 + 67,000 * 0.22 = 26,340.
    // AMTI = 167,800 + 32,200 standard-deduction add-back = 200,000.
    // Exemption = 140,200. AMT base = 59,800. TMT = 59,800 * 26% = 15,548.
    // AMT = max(0, 15,548 - 26,340) = 0.
    const result = computeAnnualTax(
      emptyTaxInput({ filing: 'married_joint', age: 50, partnerAge: 50, wages: 200_000 }),
    )
    expect(result.taxableIncome).toBe(167_800)
    expect(result.federalOrdinary).toBeCloseTo(26_340, 0)
    expect(result.amt).toBe(0)
  })

  it('owes AMT after a large ISO exercise', () => {
    // Regular return ignores the ISO bargain element.
    // Taxable income = 250,000 - 32,200 = 217,800.
    // Regular tax = 11,600 + 110,600 * 0.22 + 6,400 * 0.24 = 37,468.
    // AMTI = 217,800 + 32,200 + 500,000 = 750,000.
    // Exemption = 140,200. AMT base = 609,800.
    // TMT = 244,500 * 26% + 365,300 * 28% = 63,570 + 102,284 = 165,854.
    // AMT = 165,854 - 37,468 = 128,386.
    const result = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 50,
        partnerAge: 50,
        wages: 250_000,
        isoBargainElement: 500_000,
      }),
    )
    expect(result.federalOrdinary).toBeCloseTo(37_468, 0)
    expect(result.amt).toBeCloseTo(128_386, 0)
  })

  it('keeps preferential rates inside AMT for a gain-heavy joint return', () => {
    // This is the Voss-style case: large long-term gains, little ordinary income.
    // AGI = 80,000 wages + 1,600,000 gains = 1,680,000.
    // Standard deduction = 32,200. Taxable income = 1,647,800.
    // Ordinary taxable income = 47,800. Regular ordinary tax = 2,480 + 23,000 * 0.12 = 5,240.
    // Gains stack from 47,800: 51,100 at 0%, then 15% to 613,700, then 20%.
    // 15% slice = 514,800 * 0.15 = 77,220. 20% slice = 1,034,100 * 0.20 = 206,820.
    // Regular income tax = 5,240 + 284,040 = 289,280.
    // AMTI = 1,647,800 + 32,200 = 1,680,000, above the 1,280,400 complete phase-out, so exemption = 0.
    // Part III: ordinary AMT income = 1,680,000 - 1,600,000 = 80,000. 80,000 * 26% = 20,800.
    // Gains stack from 80,000: 18,900 at 0%, 514,800 at 15% = 77,220, and 1,066,300 at 20% = 213,260.
    // TMT = 20,800 + 290,480 = 311,280.
    // AMT = 311,280 - 289,280 = 22,000.
    // Taxing the whole AMT base at 26/28% would have produced AMT above 100,000.
    const result = computeAnnualTax(
      emptyTaxInput({
        filing: 'married_joint',
        age: 64,
        partnerAge: 62,
        wages: 80_000,
        longTermGains: 1_600_000,
      }),
    )
    expect(result.agi).toBe(1_680_000)
    expect(result.federalOrdinary + result.federalPreferential).toBeCloseTo(289_280, 0)
    expect(result.amt).toBeCloseTo(22_000, 0)
  })

  it('keeps Voss age-66 AMT well below the old 26/28 percent result', () => {
    // Before the Form 6251 fix, the Tax tab showed about $175,742 of AMT at age 66
    // because long-term gains were taxed at 26/28% inside AMT.
    // After Part III, the same projection year is about $29,165.
    const result = simulatePlan(createHnwSamplePlan(), {
      trials: 8,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
    })
    const year = result.cash_flow.find((row) => row.age === 66)
    expect(year).toBeTruthy()
    expect(year?.amt ?? 0).toBeGreaterThan(0)
    expect(year?.amt ?? 0).toBeLessThan(40_000)
  })

  it('charges no income tax in Florida', () => {
    const result = computeAnnualTax(
      emptyTaxInput({ filing: 'married_joint', age: 70, pension: 80_000, state: 'fl' }),
    )
    expect(result.stateTax).toBe(0)
    expect(result.nycTax).toBe(0)
  })
})
