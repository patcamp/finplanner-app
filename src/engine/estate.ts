import {
  FEDERAL_ESTATE_EXEMPTION_2026,
  NY_ESTATE_BRACKETS,
  NY_ESTATE_CLIFF_RATIO,
  NY_ESTATE_EXEMPTION_2026,
} from '../data/taxTables'
import type { EstateSettings, FilingStatus, Plan } from '../types/plan'

export interface EstateBreakdown {
  grossEstate: number
  outsideEstate: number
  debts: number
  charity: number
  taxableEstate: number
  federalExemption: number
  federalTax: number
  stateExemptionUsed: number
  stateTax: number
  nyCliffApplied: boolean
  heirsPretax: number
  inheritedIraTax: number
  heirsNet: number
  totalTax: number
}

export function nyEstateTaxOnFullEstate(taxableEstate: number): number {
  const estate = Math.max(0, taxableEstate)
  if (estate <= 0) return 0
  let previous = 0
  for (const bracket of NY_ESTATE_BRACKETS) {
    if (estate <= bracket.upTo) {
      return bracket.base + (estate - previous) * bracket.rate
    }
    previous = bracket.upTo === Number.POSITIVE_INFINITY ? previous : bracket.upTo
  }
  return estate * 0.16
}

export function newYorkEstateTax(
  taxableEstate: number,
  exemption = NY_ESTATE_EXEMPTION_2026,
): { tax: number; cliffApplied: boolean; exemptionUsed: number } {
  const estate = Math.max(0, taxableEstate)
  const cliff = exemption * NY_ESTATE_CLIFF_RATIO
  if (estate <= exemption) {
    return { tax: 0, cliffApplied: false, exemptionUsed: exemption }
  }
  if (estate > cliff) {
    return {
      tax: nyEstateTaxOnFullEstate(estate),
      cliffApplied: true,
      exemptionUsed: 0,
    }
  }
  const fullTax = nyEstateTaxOnFullEstate(estate)
  const phase = (estate - exemption) / Math.max(1, cliff - exemption)
  return {
    tax: fullTax * Math.min(1, Math.max(0, phase)),
    cliffApplied: false,
    exemptionUsed: exemption * (1 - phase),
  }
}

export function federalEstateTax(taxableEstate: number, exemption: number): number {
  return Math.max(0, taxableEstate - Math.max(0, exemption)) * 0.4
}

export function indexedExemption(
  base: number,
  years: number,
  inflation: number,
  indexed: boolean,
): number {
  if (!indexed) return base
  return base * (1 + Math.max(0, inflation)) ** Math.max(0, years)
}

export function householdFederalExemption(
  settings: EstateSettings,
  married: boolean,
  yearsFromNow: number,
  inflation: number,
  dollarBasis: 'today' | 'nominal' = 'today',
): number {
  // Today's-dollar plans keep the exemption in today's dollars. Indexing the
  // exemption while the estate stays real would mix nominal and real dollars.
  const indexed = settings.exemption_indexed && dollarBasis === 'nominal'
  const perPerson = indexedExemption(
    settings.federal_exemption_per_person || FEDERAL_ESTATE_EXEMPTION_2026,
    yearsFromNow,
    inflation,
    indexed,
  )
  const remaining = Math.max(0, perPerson - Math.max(0, settings.lifetime_gifts_used))
  if (married && settings.portability) return remaining * 2
  return remaining
}

export function computeEstateTax(args: {
  taxableEstate: number
  settings: EstateSettings
  married: boolean
  yearsFromNow: number
  inflation: number
  dollarBasis?: 'today' | 'nominal'
}): {
  federalExemption: number
  federalTax: number
  stateTax: number
  stateExemptionUsed: number
  nyCliffApplied: boolean
  federalTaxableEstate: number
} {
  const dollarBasis = args.dollarBasis ?? 'today'
  const federalExemption = householdFederalExemption(
    args.settings,
    args.married,
    args.yearsFromNow,
    args.inflation,
    dollarBasis,
  )
  const indexState = args.settings.exemption_indexed && dollarBasis === 'nominal'

  let stateTax = 0
  let stateExemptionUsed = 0
  let nyCliffApplied = false
  if (args.settings.state_estate_tax === 'ny') {
    const nyExemption = indexedExemption(
      args.settings.state_exemption || NY_ESTATE_EXEMPTION_2026,
      args.yearsFromNow,
      args.inflation,
      indexState,
    )
    const ny = newYorkEstateTax(args.taxableEstate, nyExemption)
    stateTax = ny.tax
    stateExemptionUsed = ny.exemptionUsed
    nyCliffApplied = ny.cliffApplied
  } else if (args.settings.state_estate_tax === 'custom') {
    stateExemptionUsed = Math.max(0, args.settings.state_exemption)
    stateTax =
      Math.max(0, args.taxableEstate - stateExemptionUsed) * Math.max(0, args.settings.state_rate)
  }

  // State estate tax is deductible in arriving at the federal taxable estate.
  const federalTaxableEstate = Math.max(0, args.taxableEstate - stateTax)
  const federalTax = federalEstateTax(federalTaxableEstate, federalExemption)
  return {
    federalExemption,
    federalTax,
    stateTax,
    stateExemptionUsed,
    nyCliffApplied,
    federalTaxableEstate,
  }
}

export function filingForPlan(plan: Plan, survivor: boolean, yearsSinceDeath = 1): FilingStatus {
  const married = plan.household.members.some((member) => member.role === 'partner')
  if (!married) return 'single'
  // The year of death is still filed jointly. After that the survivor files single,
  // which is the widow's penalty, unless a qualifying-surviving-spouse election applies.
  if (!survivor) return plan.tax.filing_status === 'single' ? 'married_joint' : plan.tax.filing_status
  if (yearsSinceDeath <= 0) return 'married_joint'
  const hasMinorChild = plan.household.members.some(
    (member) => member.role === 'dependent' && member.current_age < 19,
  )
  if (hasMinorChild && yearsSinceDeath <= 2) return 'qualifying_surviving_spouse'
  return 'single'
}
