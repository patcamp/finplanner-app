import type { FilingStatus } from '../types/plan'

export const TAX_TABLE_VERSION = '2026.1'
export const TAX_BASE_YEAR = 2026

export interface Bracket {
  upTo: number
  rate: number
}

/**
 * 2026 federal figures under current law after the 2025 reconciliation act.
 * Sources: IRS Rev. Proc. 2025-32; IRS Publication 505 (2026); SSA 2026 COLA fact sheet;
 * IRS Form 8959 instructions (2026); CMS 2026 IRMAA fact sheet.
 */
export const FEDERAL_2026 = {
  ordinary: {
    single: [
      { upTo: 12_400, rate: 0.1 },
      { upTo: 50_400, rate: 0.12 },
      { upTo: 105_700, rate: 0.22 },
      { upTo: 201_775, rate: 0.24 },
      { upTo: 256_225, rate: 0.32 },
      { upTo: 640_600, rate: 0.35 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.37 },
    ],
    married_joint: [
      { upTo: 24_800, rate: 0.1 },
      { upTo: 100_800, rate: 0.12 },
      { upTo: 211_400, rate: 0.22 },
      { upTo: 403_550, rate: 0.24 },
      { upTo: 512_450, rate: 0.32 },
      { upTo: 768_700, rate: 0.35 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.37 },
    ],
  },
  standardDeduction: { single: 16_100, married_joint: 32_200 },
  additionalStandard65: { single: 2_050, married_joint: 1_650 },
  ltcg: {
    single: { zero: 49_450, fifteen: 545_500 },
    married_joint: { zero: 98_900, fifteen: 613_700 },
  },
  niitRate: 0.038,
  /** Statutory, not indexed. IRC 1411. */
  niitThreshold: { single: 200_000, married_joint: 250_000 },
  additionalMedicareRate: 0.009,
  /** Statutory, not indexed. IRC 3101(b)(2). */
  additionalMedicareThreshold: { single: 200_000, married_joint: 250_000 },
  ssWageBase: 184_500,
  ssEmployeeRate: 0.062,
  medicareEmployeeRate: 0.0145,
  seNetEarningsFactor: 0.9235,
  /** Statutory provisional-income thresholds, not indexed. IRC 86. */
  ssProvisional: {
    single: { first: 25_000, second: 34_000 },
    married_joint: { first: 32_000, second: 44_000 },
  },
  seniorDeduction: 6_000,
  seniorPhaseoutStart: { single: 75_000, married_joint: 150_000 },
  seniorPhaseoutRate: 0.06,
  seniorDeductionLastYear: 2028,
  saltCap: 40_400,
  saltPhaseStart: 505_000,
  saltPhaseRate: 0.3,
  saltFloor: 10_000,
  saltRevertYear: 2030,
  saltRevertCap: 10_000,
  qbiRate: 0.2,
  qbiThreshold: { single: 201_750, married_joint: 403_500 },
  qbiPhaseRange: { single: 75_000, married_joint: 150_000 },
  amtExemption: { single: 90_100, married_joint: 140_200 },
  amtPhaseStart: { single: 500_000, married_joint: 1_000_000 },
  /** OBBBA section 70107: exemption phases out at 50% of AMTI above the threshold. */
  amtPhaseRate: 0.5,
  amtRateBreak: 244_500,
  capitalLossOrdinaryLimit: 3_000,
  charitableCashAgiLimit: 0.6,
  charitablePropertyAgiLimit: 0.3,
  charitableAgiFloor: 0.005,
  qcdLimit: 111_000,
} as const

export function jointLike(filing: FilingStatus): boolean {
  return filing === 'married_joint' || filing === 'qualifying_surviving_spouse'
}

export function filingKey(filing: FilingStatus): 'single' | 'married_joint' {
  return jointLike(filing) ? 'married_joint' : 'single'
}

/** Unindexed nominal thresholds shrink in today's dollars as prices rise. */
export function realUnindexed(nominal: number, yearsFromBase: number, inflation: number): number {
  return nominal / (1 + Math.max(0, inflation)) ** Math.max(0, yearsFromBase)
}

export function indexedAmount(base: number, yearsFromBase: number, inflation: number): number {
  // Today's-dollar plans keep indexed amounts constant in real terms.
  void yearsFromBase
  void inflation
  return base
}

export interface StateBracketTable {
  citation: string
  standardDeduction: { single: number; married_joint: number }
  brackets: { single: Bracket[]; married_joint: Bracket[] }
  millionaireSurtax?: { threshold: number; rate: number }
}

/** NY DTF resident rate schedule used for 2026 planning, with NYC resident rates stacked separately. */
export const NY_STATE: StateBracketTable = {
  citation: 'NY DTF IT-201 rate schedule; NY pension exclusion Tax Law 612(c)(3-a)',
  standardDeduction: { single: 8_000, married_joint: 16_050 },
  brackets: {
    single: [
      { upTo: 8_500, rate: 0.04 },
      { upTo: 11_700, rate: 0.045 },
      { upTo: 13_900, rate: 0.0525 },
      { upTo: 80_650, rate: 0.055 },
      { upTo: 215_400, rate: 0.06 },
      { upTo: 1_077_550, rate: 0.0685 },
      { upTo: 5_000_000, rate: 0.0965 },
      { upTo: 25_000_000, rate: 0.103 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.109 },
    ],
    married_joint: [
      { upTo: 17_150, rate: 0.04 },
      { upTo: 23_600, rate: 0.045 },
      { upTo: 27_900, rate: 0.0525 },
      { upTo: 161_550, rate: 0.055 },
      { upTo: 323_200, rate: 0.06 },
      { upTo: 2_155_350, rate: 0.0685 },
      { upTo: 5_000_000, rate: 0.0965 },
      { upTo: 25_000_000, rate: 0.103 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.109 },
    ],
  },
}

export const NYC_BRACKETS: { single: Bracket[]; married_joint: Bracket[] } = {
  single: [
    { upTo: 12_000, rate: 0.03078 },
    { upTo: 25_000, rate: 0.03762 },
    { upTo: 50_000, rate: 0.03819 },
    { upTo: Number.POSITIVE_INFINITY, rate: 0.03876 },
  ],
  married_joint: [
    { upTo: 21_600, rate: 0.03078 },
    { upTo: 45_000, rate: 0.03762 },
    { upTo: 90_000, rate: 0.03819 },
    { upTo: Number.POSITIVE_INFINITY, rate: 0.03876 },
  ],
}

export const NJ_STATE: StateBracketTable = {
  citation: 'NJ Division of Taxation GIT rate schedule, planning table',
  standardDeduction: { single: 0, married_joint: 0 },
  brackets: {
    single: [
      { upTo: 20_000, rate: 0.014 },
      { upTo: 35_000, rate: 0.0175 },
      { upTo: 40_000, rate: 0.035 },
      { upTo: 75_000, rate: 0.05525 },
      { upTo: 500_000, rate: 0.0637 },
      { upTo: 1_000_000, rate: 0.0897 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.1075 },
    ],
    married_joint: [
      { upTo: 20_000, rate: 0.014 },
      { upTo: 50_000, rate: 0.0175 },
      { upTo: 70_000, rate: 0.0245 },
      { upTo: 80_000, rate: 0.035 },
      { upTo: 150_000, rate: 0.05525 },
      { upTo: 500_000, rate: 0.0637 },
      { upTo: 1_000_000, rate: 0.0897 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.1075 },
    ],
  },
}

export const CT_STATE: StateBracketTable = {
  citation: 'CT DRS income tax rate schedule, planning table',
  standardDeduction: { single: 0, married_joint: 0 },
  brackets: {
    single: [
      { upTo: 10_000, rate: 0.02 },
      { upTo: 50_000, rate: 0.045 },
      { upTo: 100_000, rate: 0.055 },
      { upTo: 200_000, rate: 0.06 },
      { upTo: 250_000, rate: 0.065 },
      { upTo: 500_000, rate: 0.069 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.0699 },
    ],
    married_joint: [
      { upTo: 20_000, rate: 0.02 },
      { upTo: 100_000, rate: 0.045 },
      { upTo: 200_000, rate: 0.055 },
      { upTo: 400_000, rate: 0.06 },
      { upTo: 500_000, rate: 0.065 },
      { upTo: 1_000_000, rate: 0.069 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.0699 },
    ],
  },
}

export const CA_STATE: StateBracketTable = {
  citation: 'CA FTB rate schedule, planning table; mental-health surtax above $1M',
  standardDeduction: { single: 5_540, married_joint: 11_080 },
  brackets: {
    single: [
      { upTo: 10_756, rate: 0.01 },
      { upTo: 25_499, rate: 0.02 },
      { upTo: 40_245, rate: 0.04 },
      { upTo: 55_866, rate: 0.06 },
      { upTo: 70_606, rate: 0.08 },
      { upTo: 360_659, rate: 0.093 },
      { upTo: 432_787, rate: 0.103 },
      { upTo: 721_314, rate: 0.113 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.123 },
    ],
    married_joint: [
      { upTo: 21_512, rate: 0.01 },
      { upTo: 50_998, rate: 0.02 },
      { upTo: 80_490, rate: 0.04 },
      { upTo: 111_732, rate: 0.06 },
      { upTo: 141_212, rate: 0.08 },
      { upTo: 721_318, rate: 0.093 },
      { upTo: 865_574, rate: 0.103 },
      { upTo: 1_442_628, rate: 0.113 },
      { upTo: Number.POSITIVE_INFINITY, rate: 0.123 },
    ],
  },
  millionaireSurtax: { threshold: 1_000_000, rate: 0.01 },
}

export const MA_STATE: StateBracketTable = {
  citation: 'MA DOR; 4% millionaire surtax on taxable income above $1,083,150 (2026 planning figure)',
  standardDeduction: { single: 0, married_joint: 0 },
  brackets: {
    single: [{ upTo: Number.POSITIVE_INFINITY, rate: 0.05 }],
    married_joint: [{ upTo: Number.POSITIVE_INFINITY, rate: 0.05 }],
  },
  millionaireSurtax: { threshold: 1_083_150, rate: 0.04 },
}

export function taxFromBrackets(income: number, brackets: Bracket[]): number {
  let remaining = Math.max(0, income)
  let tax = 0
  let previous = 0
  for (const bracket of brackets) {
    const slice = Math.min(remaining, bracket.upTo - previous)
    tax += slice * bracket.rate
    remaining -= slice
    previous = bracket.upTo
    if (remaining <= 0) break
  }
  return tax
}

export function marginalBracketRate(income: number, brackets: Bracket[]): number {
  const taxable = Math.max(0, income)
  for (const bracket of brackets) {
    if (taxable <= bracket.upTo) return bracket.rate
  }
  return brackets[brackets.length - 1]?.rate ?? 0
}
