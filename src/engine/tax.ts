import {
  ADDITIONAL_STANDARD_DEDUCTION_65,
  IRMAA_TIERS_2026,
  LTCG_THRESHOLDS_2026,
  NIIT_RATE,
  NIIT_THRESHOLD,
  ORDINARY_BRACKETS_2026,
  QCD_LIMIT_2026,
  SS_BASE,
  STANDARD_DEDUCTION_2026,
  UNIFORM_LIFETIME,
} from '../data/taxTables'
import type { FilingStatus, TaxSettings } from '../types/plan'

export interface TaxInput {
  filing: FilingStatus
  age: number
  partnerAge?: number
  wages: number
  pension: number
  socialSecurity: number
  otherOrdinary: number
  iraDistributions: number
  rothConversions: number
  qcd: number
  longTermGains: number
  taxExemptInterest?: number
  stateOrdinaryRate: number
  stateLtcgRate: number
  medicarePeople: number
}

export interface TaxResult {
  agi: number
  taxableIncome: number
  ordinaryTaxable: number
  taxableSocialSecurity: number
  federalOrdinary: number
  federalLtcg: number
  niit: number
  stateTax: number
  irmaa: number
  totalTax: number
  magi: number
  qcdApplied: number
}

export function rmdStartAge(birthYear: number): 73 | 75 {
  return birthYear >= 1960 ? 75 : 73
}

export function birthYearFromAge(currentAge: number, meetingYear: number): number {
  return meetingYear - Math.round(currentAge)
}

export function uniformLifetimeDivisor(age: number): number {
  const rounded = Math.min(100, Math.max(72, Math.round(age)))
  return UNIFORM_LIFETIME[rounded] ?? 6.4
}

export function requiredMinimumDistribution(
  traditionalBalance: number,
  ownerAge: number,
  birthYear: number,
): number {
  if (ownerAge < rmdStartAge(birthYear)) return 0
  const divisor = uniformLifetimeDivisor(ownerAge)
  if (divisor <= 0) return 0
  return Math.max(0, traditionalBalance) / divisor
}

export function standardDeduction(
  filing: FilingStatus,
  age: number,
  partnerAge?: number,
): number {
  let deduction = STANDARD_DEDUCTION_2026[filing]
  const extra = ADDITIONAL_STANDARD_DEDUCTION_65[filing]
  if (age >= 65) deduction += extra
  if (filing === 'married_joint' && (partnerAge ?? 0) >= 65) deduction += extra
  return deduction
}

export function taxOnOrdinaryBrackets(taxableIncome: number, filing: FilingStatus): number {
  let remaining = Math.max(0, taxableIncome)
  let tax = 0
  let previous = 0
  for (const bracket of ORDINARY_BRACKETS_2026[filing]) {
    const width = bracket.upTo - previous
    const slice = Math.min(remaining, width)
    tax += slice * bracket.rate
    remaining -= slice
    previous = bracket.upTo
    if (remaining <= 0) break
  }
  return tax
}

export function taxableSocialSecurity(
  socialSecurity: number,
  otherIncome: number,
  filing: FilingStatus,
): number {
  const ss = Math.max(0, socialSecurity)
  if (ss <= 0) return 0
  const combined = Math.max(0, otherIncome) + ss * 0.5
  const { first, second } = SS_BASE[filing]
  if (combined <= first) return 0
  if (combined <= second) {
    return Math.min(ss * 0.5, (combined - first) * 0.5)
  }
  const lower = Math.min(ss * 0.5, (second - first) * 0.5)
  return Math.min(ss * 0.85, lower + (combined - second) * 0.85)
}

export function longTermCapitalGainsTax(
  ordinaryTaxable: number,
  gains: number,
  filing: FilingStatus,
): number {
  const ltcg = Math.max(0, gains)
  if (ltcg <= 0) return 0
  const { zero, fifteen } = LTCG_THRESHOLDS_2026[filing]
  const start = Math.max(0, ordinaryTaxable)
  const end = start + ltcg
  const atFifteen = Math.max(0, Math.min(end, fifteen) - Math.max(start, zero))
  const atTwenty = Math.max(0, end - Math.max(start, fifteen))
  return atFifteen * 0.15 + atTwenty * 0.2
}

export function niitTax(
  magi: number,
  netInvestmentIncome: number,
  filing: FilingStatus,
): number {
  const excess = Math.max(0, magi - NIIT_THRESHOLD[filing])
  return Math.max(0, Math.min(excess, Math.max(0, netInvestmentIncome))) * NIIT_RATE
}

export function irmaaAnnualSurcharge(
  magi: number,
  filing: FilingStatus,
  medicarePeople: number,
): number {
  if (medicarePeople <= 0) return 0
  const tiers = IRMAA_TIERS_2026[filing]
  let monthly = 0
  for (const tier of tiers) {
    if (magi > tier.magiOver) {
      monthly = tier.partBSurchargeMonthly + tier.partDSurchargeMonthly
    }
  }
  return monthly * 12 * medicarePeople
}

export function qcdAllowed(age: number, requested: number, iraBalance: number): number {
  if (age < 70.5) return 0
  return Math.min(Math.max(0, requested), QCD_LIMIT_2026, Math.max(0, iraBalance))
}

export function computeTax(input: TaxInput): TaxResult {
  const qcdApplied = Math.min(Math.max(0, input.qcd), Math.max(0, input.iraDistributions))
  const taxableIra = Math.max(0, input.iraDistributions - qcdApplied)
  const otherOrdinary =
    Math.max(0, input.wages) +
    Math.max(0, input.pension) +
    Math.max(0, input.otherOrdinary) +
    taxableIra +
    Math.max(0, input.rothConversions)
  const taxableSs = taxableSocialSecurity(input.socialSecurity, otherOrdinary, input.filing)
  const agi = otherOrdinary + taxableSs + Math.max(0, input.longTermGains)
  const deduction = standardDeduction(input.filing, input.age, input.partnerAge)
  const taxableIncome = Math.max(0, agi - deduction)
  const ordinaryTaxable = Math.max(0, taxableIncome - Math.max(0, input.longTermGains))
  const federalOrdinary = taxOnOrdinaryBrackets(ordinaryTaxable, input.filing)
  const federalLtcg = longTermCapitalGainsTax(
    ordinaryTaxable,
    Math.max(0, input.longTermGains),
    input.filing,
  )
  const magi = agi + Math.max(0, input.taxExemptInterest ?? 0)
  const nii = Math.max(0, input.longTermGains)
  const niit = niitTax(magi, nii, input.filing)
  const stateTax =
    ordinaryTaxable * Math.max(0, input.stateOrdinaryRate) +
    Math.max(0, input.longTermGains) * Math.max(0, input.stateLtcgRate)
  const irmaa = irmaaAnnualSurcharge(magi, input.filing, input.medicarePeople)
  const totalTax = federalOrdinary + federalLtcg + niit + stateTax + irmaa
  return {
    agi,
    taxableIncome,
    ordinaryTaxable,
    taxableSocialSecurity: taxableSs,
    federalOrdinary,
    federalLtcg,
    niit,
    stateTax,
    irmaa,
    totalTax,
    magi,
    qcdApplied,
  }
}

export function stateRates(tax: TaxSettings): { ordinary: number; ltcg: number } {
  if (tax.state_preset === 'none') return { ordinary: 0, ltcg: 0 }
  if (tax.state_preset === 'ny_nyc') return { ordinary: 0.109, ltcg: 0.109 }
  return {
    ordinary: Math.max(0, tax.state_ordinary_rate),
    ltcg: Math.max(0, tax.state_ltcg_rate),
  }
}

export function bracketCeiling(filing: FilingStatus, rate: number): number {
  const brackets = ORDINARY_BRACKETS_2026[filing]
  for (const bracket of brackets) {
    if (bracket.rate + 1e-9 >= rate) return bracket.upTo
  }
  return Number.POSITIVE_INFINITY
}

/** Ordinary taxable income still available before crossing the chosen bracket ceiling. */
export function roomInBracket(
  ordinaryTaxable: number,
  filing: FilingStatus,
  targetRate: number,
): number {
  const ceiling = bracketCeiling(filing, targetRate)
  if (!Number.isFinite(ceiling)) return Number.POSITIVE_INFINITY
  return Math.max(0, ceiling - Math.max(0, ordinaryTaxable))
}
