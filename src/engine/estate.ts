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
): number {
  const perPerson = indexedExemption(
    settings.federal_exemption_per_person || FEDERAL_ESTATE_EXEMPTION_2026,
    yearsFromNow,
    inflation,
    settings.exemption_indexed,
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
}): {
  federalExemption: number
  federalTax: number
  stateTax: number
  stateExemptionUsed: number
  nyCliffApplied: boolean
} {
  const federalExemption = householdFederalExemption(
    args.settings,
    args.married,
    args.yearsFromNow,
    args.inflation,
  )
  const federalTax = federalEstateTax(args.taxableEstate, federalExemption)
  if (args.settings.state_estate_tax === 'none') {
    return {
      federalExemption,
      federalTax,
      stateTax: 0,
      stateExemptionUsed: 0,
      nyCliffApplied: false,
    }
  }
  if (args.settings.state_estate_tax === 'ny') {
    const nyExemption = indexedExemption(
      args.settings.state_exemption || NY_ESTATE_EXEMPTION_2026,
      args.yearsFromNow,
      args.inflation,
      args.settings.exemption_indexed,
    )
    const ny = newYorkEstateTax(args.taxableEstate, nyExemption)
    return {
      federalExemption,
      federalTax,
      stateTax: ny.tax,
      stateExemptionUsed: ny.exemptionUsed,
      nyCliffApplied: ny.cliffApplied,
    }
  }
  const customExemption = Math.max(0, args.settings.state_exemption)
  const stateTax =
    Math.max(0, args.taxableEstate - customExemption) * Math.max(0, args.settings.state_rate)
  return {
    federalExemption,
    federalTax,
    stateTax,
    stateExemptionUsed: customExemption,
    nyCliffApplied: false,
  }
}

export function filingForPlan(plan: Plan, survivor: boolean): FilingStatus {
  if (survivor) return 'single'
  return plan.household.members.some((member) => member.role === 'partner')
    ? plan.tax.filing_status
    : 'single'
}
