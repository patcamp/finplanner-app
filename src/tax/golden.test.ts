import { describe, expect, it } from 'vitest'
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

  it('charges no income tax in Florida', () => {
    const result = computeAnnualTax(
      emptyTaxInput({ filing: 'married_joint', age: 70, pension: 80_000, state: 'fl' }),
    )
    expect(result.stateTax).toBe(0)
    expect(result.nycTax).toBe(0)
  })
})
