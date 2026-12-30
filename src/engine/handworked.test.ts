import { describe, expect, it } from 'vitest'
import { DEFAULT_ESTATE } from './migrate'
import { computeEstateTax, newYorkEstateTax } from './estate'
import { computeTax, irmaaAnnualSurcharge } from './tax'
import { withdrawFromSleeves, type SleeveBalances } from './withdrawals'

function sleeves(partial: Partial<SleeveBalances>): SleeveBalances {
  return {
    cash: 0,
    taxable: 0,
    taxableBasis: 0,
    traditional: 0,
    roth: 0,
    hsa: 0,
    college: 0,
    concentrated: 0,
    concentratedBasis: 0,
    alternatives: 0,
    ...partial,
  }
}

describe('hand-worked estate tax', () => {
  it('taxes a married couple with portability in today\'s dollars', () => {
    // Two $15M exemptions with portability shelter $30M.
    // $25M estate: 25M - 30M < 0, federal tax = 0.
    // $30M estate: 30M - 30M = 0, federal tax = 0.
    // $40M estate: (40M - 30M) * 40% = $4,000,000.
    // $50M estate: (50M - 30M) * 40% = $8,000,000.
    const settings = { ...DEFAULT_ESTATE, portability: true, state_estate_tax: 'none' as const }
    const at = (estate: number) =>
      computeEstateTax({
        taxableEstate: estate,
        settings,
        married: true,
        yearsFromNow: 34,
        inflation: 0.025,
        dollarBasis: 'today',
      })

    expect(at(25_000_000).federalExemption).toBe(30_000_000)
    expect(at(25_000_000).federalTax).toBe(0)
    expect(at(30_000_000).federalTax).toBe(0)
    expect(at(40_000_000).federalTax).toBe(4_000_000)
    expect(at(50_000_000).federalTax).toBe(8_000_000)
  })

  it('deducts state estate tax before applying the federal exemption', () => {
    // Taxable estate $50M. Suppose state tax is $5M.
    // Federal taxable estate = 50M - 5M = 45M.
    // Federal tax = (45M - 30M) * 40% = $6,000,000.
    const result = computeEstateTax({
      taxableEstate: 50_000_000,
      settings: {
        ...DEFAULT_ESTATE,
        portability: true,
        state_estate_tax: 'custom',
        state_exemption: 0,
        state_rate: 0.1,
      },
      married: true,
      yearsFromNow: 0,
      inflation: 0,
    })
    expect(result.stateTax).toBe(5_000_000)
    expect(result.federalTaxableEstate).toBe(45_000_000)
    expect(result.federalTax).toBe(6_000_000)
  })

  it('applies the New York cliff below, at, and above 105% of the exemption', () => {
    const exemption = 7_350_000
    const cliff = exemption * 1.05 // 7,717,500

    // Below the exemption: no New York estate tax.
    expect(newYorkEstateTax(7_350_000, exemption)).toEqual({
      tax: 0,
      cliffApplied: false,
      exemptionUsed: exemption,
    })

    // At 105%, the phase-out is complete, so the tax equals the full-estate tax.
    // $7,717,500 falls in the 13.6% bracket, which starts at $7,100,000 with $650,800 of tax below it.
    // Full tax = 650,800 + (7,717,500 - 7,100,000) * 0.136 = 650,800 + 83,980 = 734,780.
    const atCliff = newYorkEstateTax(cliff, exemption)
    expect(atCliff.cliffApplied).toBe(false)
    expect(atCliff.tax).toBeCloseTo(734_780, 0)

    // Above 105%, the exemption disappears and the whole estate is taxed.
    // $8,000,000 is in the same 13.6% bracket.
    // Tax = 650,800 + (8,000,000 - 7,100,000) * 0.136 = 650,800 + 122,400 = 773,200.
    const overCliff = newYorkEstateTax(8_000_000, exemption)
    expect(overCliff.cliffApplied).toBe(true)
    expect(overCliff.exemptionUsed).toBe(0)
    expect(overCliff.tax).toBeCloseTo(773_200, 0)
  })
})

describe('hand-worked income tax', () => {
  it('computes one joint-return year with ordinary income, gains, and NIIT', () => {
    // Pension 40,000 + IRA 80,000 = 120,000 other ordinary income.
    // Social Security 40,000. Combined income = 120,000 + 20,000 = 140,000, above 44,000,
    // so taxable Social Security = min(34,000, 6,000 + 0.85 * 96,000) = 34,000.
    // AGI = 120,000 + 34,000 + 30,000 gains = 184,000.
    // Standard deduction, both 65+: 32,200 + 1,650 + 1,650 = 35,500.
    // Taxable income before the senior deduction = 148,500.
    // Both spouses are 65+, so the senior deduction starts at 12,000 and phases out
    // by 6% of MAGI above 150,000: 12,000 - 0.06 * 34,000 = 9,960.
    // Ordinary taxable income = 148,500 - 9,960 - 30,000 gains = 108,540.
    // Ordinary tax = 2,480 + 9,120 + 7,740 * 0.22 = 13,302.8.
    // Ordinary taxable income 118,500 is above the 98,900 zero-rate gains threshold,
    // so all 30,000 of gains are taxed at 15% = 4,500.
    // MAGI 184,000 is below the 250,000 NIIT threshold, so NIIT = 0.
    const result = computeTax({
      filing: 'married_joint',
      age: 70,
      partnerAge: 68,
      wages: 0,
      pension: 40_000,
      socialSecurity: 40_000,
      otherOrdinary: 0,
      iraDistributions: 80_000,
      rothConversions: 0,
      qcd: 0,
      longTermGains: 30_000,
      stateOrdinaryRate: 0,
      stateLtcgRate: 0,
      medicarePeople: 0,
    })
    expect(result.taxableSocialSecurity).toBe(34_000)
    expect(result.agi).toBe(184_000)
    expect(result.ordinaryTaxable).toBe(108_540)
    expect(result.federalOrdinary).toBeCloseTo(13_302.8, 0)
    expect(result.federalLtcg).toBeCloseTo(4_500, 0)
    expect(result.niit).toBe(0)

    // Raise gains so MAGI clears 250,000 and gains are large enough for NIIT.
    // Extra gains 100,000. MAGI = 284,000. NIIT = min(34,000, 130,000) * 3.8% = 1,292.
    const withNiit = computeTax({
      filing: 'married_joint',
      age: 70,
      partnerAge: 68,
      wages: 0,
      pension: 40_000,
      socialSecurity: 40_000,
      otherOrdinary: 0,
      iraDistributions: 80_000,
      rothConversions: 0,
      qcd: 0,
      longTermGains: 130_000,
      stateOrdinaryRate: 0,
      stateLtcgRate: 0,
      medicarePeople: 0,
    })
    expect(withNiit.magi).toBe(284_000)
    expect(withNiit.niit).toBeCloseTo(1_292, 0)
  })

  it('moves IRMAA up a tier when a Roth conversion raises MAGI', () => {
    // Married IRMAA: MAGI above 218,000 and up to 274,000 is the first surcharge tier.
    // Two people: (81.20 + 14.50) * 12 * 2 = 2,296.80.
    // MAGI above 274,000 enters the next tier: (202.90 + 37.50) * 12 * 2 = 5,769.60.
    const before = irmaaAnnualSurcharge(270_000, 'married_joint', 2)
    const afterConversion = irmaaAnnualSurcharge(270_000 + 20_000, 'married_joint', 2)
    expect(before).toBeCloseTo(2_296.8, 5)
    expect(afterConversion).toBeCloseTo(5_769.6, 5)
    expect(afterConversion).toBeGreaterThan(before)
  })
})

describe('hand-worked withdrawals', () => {
  it('fills a lower bracket from the traditional account when room remains', () => {
    // Need 50,000. Traditional 80,000, taxable 80,000.
    // Conventional takes all 50,000 from taxable.
    // Bracket fill takes 30,000 from traditional because that is the remaining room,
    // then 20,000 from taxable.
    const start = sleeves({ taxable: 80_000, taxableBasis: 80_000, traditional: 80_000 })
    const conventional = withdrawFromSleeves(start, 50_000, 'conventional')
    const filled = withdrawFromSleeves(start, 50_000, 'bracket_fill', 30_000)
    expect(conventional.taxableTaken).toBe(50_000)
    expect(conventional.traditionalTaken).toBe(0)
    expect(filled.traditionalTaken).toBe(30_000)
    expect(filled.taxableTaken).toBe(20_000)
  })

  it('reconciles proportional and conventional withdrawals to the same cash need', () => {
    // Start: cash 10,000, taxable 40,000, traditional 30,000, Roth 20,000. Total 100,000.
    // A 25,000 need leaves 75,000 under either order, because each method withdraws the cash need
    // and neither method spends more than that need.
    const start = sleeves({
      cash: 10_000,
      taxable: 40_000,
      taxableBasis: 40_000,
      traditional: 30_000,
      roth: 20_000,
    })
    const conventional = withdrawFromSleeves(start, 25_000, 'conventional')
    const proportional = withdrawFromSleeves(start, 25_000, 'proportional')
    const conventionalLeft =
      conventional.sleeves.cash +
      conventional.sleeves.taxable +
      conventional.sleeves.traditional +
      conventional.sleeves.roth
    const proportionalLeft =
      proportional.sleeves.cash +
      proportional.sleeves.taxable +
      proportional.sleeves.traditional +
      proportional.sleeves.roth
    expect(conventional.unmet).toBe(0)
    expect(proportional.unmet).toBe(0)
    expect(conventionalLeft).toBeCloseTo(75_000, 6)
    expect(proportionalLeft).toBeCloseTo(75_000, 6)
    // Ending wealth plus the cash withdrawn equals starting wealth.
    expect(conventionalLeft + 25_000).toBeCloseTo(100_000, 6)
    expect(proportionalLeft + 25_000).toBeCloseTo(100_000, 6)
  })
})
