import type { FilingStatus } from '../types/plan'

export interface OrdinaryBracket {
  upTo: number
  rate: number
}

/** 2026 federal ordinary brackets, taxable income. Current law (Rev. Proc. 2025-32). */
const SINGLE_BRACKETS: OrdinaryBracket[] = [
    { upTo: 12_400, rate: 0.1 },
    { upTo: 50_400, rate: 0.12 },
    { upTo: 105_700, rate: 0.22 },
    { upTo: 201_775, rate: 0.24 },
    { upTo: 256_225, rate: 0.32 },
    { upTo: 640_600, rate: 0.35 },
    { upTo: Number.POSITIVE_INFINITY, rate: 0.37 },
  ]

const JOINT_BRACKETS: OrdinaryBracket[] = [
    { upTo: 24_800, rate: 0.1 },
    { upTo: 100_800, rate: 0.12 },
    { upTo: 211_400, rate: 0.22 },
    { upTo: 403_550, rate: 0.24 },
    { upTo: 512_450, rate: 0.32 },
    { upTo: 768_700, rate: 0.35 },
    { upTo: Number.POSITIVE_INFINITY, rate: 0.37 },
  ]

export const ORDINARY_BRACKETS_2026: Record<FilingStatus, OrdinaryBracket[]> = {
  single: SINGLE_BRACKETS,
  married_joint: JOINT_BRACKETS,
  qualifying_surviving_spouse: JOINT_BRACKETS,
}

export const STANDARD_DEDUCTION_2026: Record<FilingStatus, number> = {
  single: 16_100,
  married_joint: 32_200,
  qualifying_surviving_spouse: 32_200,
}

export const ADDITIONAL_STANDARD_DEDUCTION_65 = {
  single: 2_050,
  married_joint: 1_650,
  qualifying_surviving_spouse: 1_650,
}

/** Taxable-income thresholds where the 15% and 20% LTCG rates begin. */
export const LTCG_THRESHOLDS_2026: Record<FilingStatus, { zero: number; fifteen: number }> = {
  single: { zero: 49_450, fifteen: 545_500 },
  married_joint: { zero: 98_900, fifteen: 613_700 },
  qualifying_surviving_spouse: { zero: 98_900, fifteen: 613_700 },
}

export const NIIT_RATE = 0.038
export const NIIT_THRESHOLD: Record<FilingStatus, number> = {
  single: 200_000,
  married_joint: 250_000,
  qualifying_surviving_spouse: 250_000,
}

export const SS_BASE: Record<FilingStatus, { first: number; second: number }> = {
  single: { first: 25_000, second: 34_000 },
  married_joint: { first: 32_000, second: 44_000 },
  qualifying_surviving_spouse: { first: 32_000, second: 44_000 },
}

export const QCD_LIMIT_2026 = 111_000
export const GIFT_ANNUAL_EXCLUSION_2026 = 19_000
export const FEDERAL_ESTATE_EXEMPTION_2026 = 15_000_000
export const NY_ESTATE_EXEMPTION_2026 = 7_350_000
export const NY_ESTATE_CLIFF_RATIO = 1.05

/** Illustrative NY + NYC combined ordinary rate for the preset. */
export const NY_NYC_ORDINARY_RATE = 0.109
export const NY_NYC_LTCG_RATE = 0.109

export interface IrmaaTier {
  magiOver: number
  partBSurchargeMonthly: number
  partDSurchargeMonthly: number
}

/** 2026 IRMAA, using 2026 MAGI thresholds as a planning proxy. */
export const IRMAA_TIERS_2026: Record<FilingStatus, IrmaaTier[]> = {
  single: [
    { magiOver: 109_000, partBSurchargeMonthly: 81.2, partDSurchargeMonthly: 14.5 },
    { magiOver: 137_000, partBSurchargeMonthly: 202.9, partDSurchargeMonthly: 37.5 },
    { magiOver: 171_000, partBSurchargeMonthly: 324.6, partDSurchargeMonthly: 60.4 },
    { magiOver: 205_000, partBSurchargeMonthly: 446.3, partDSurchargeMonthly: 83.3 },
    { magiOver: 500_000, partBSurchargeMonthly: 487.0, partDSurchargeMonthly: 91.0 },
  ],
  married_joint: [
    { magiOver: 218_000, partBSurchargeMonthly: 81.2, partDSurchargeMonthly: 14.5 },
    { magiOver: 274_000, partBSurchargeMonthly: 202.9, partDSurchargeMonthly: 37.5 },
    { magiOver: 342_000, partBSurchargeMonthly: 324.6, partDSurchargeMonthly: 60.4 },
    { magiOver: 410_000, partBSurchargeMonthly: 446.3, partDSurchargeMonthly: 83.3 },
    { magiOver: 750_000, partBSurchargeMonthly: 487.0, partDSurchargeMonthly: 91.0 },
  ],
  qualifying_surviving_spouse: [
    { magiOver: 218_000, partBSurchargeMonthly: 81.2, partDSurchargeMonthly: 14.5 },
    { magiOver: 274_000, partBSurchargeMonthly: 202.9, partDSurchargeMonthly: 37.5 },
    { magiOver: 342_000, partBSurchargeMonthly: 324.6, partDSurchargeMonthly: 60.4 },
    { magiOver: 410_000, partBSurchargeMonthly: 446.3, partDSurchargeMonthly: 83.3 },
    { magiOver: 750_000, partBSurchargeMonthly: 487.0, partDSurchargeMonthly: 91.0 },
  ],
}

/** IRS Uniform Lifetime Table divisors, ages 72–100. */
export const UNIFORM_LIFETIME: Record<number, number> = {
  72: 27.4,
  73: 26.5,
  74: 25.5,
  75: 24.6,
  76: 23.7,
  77: 22.9,
  78: 22.0,
  79: 21.1,
  80: 20.2,
  81: 19.4,
  82: 18.5,
  83: 17.7,
  84: 16.8,
  85: 16.0,
  86: 15.2,
  87: 14.4,
  88: 13.7,
  89: 12.9,
  90: 12.2,
  91: 11.5,
  92: 10.8,
  93: 10.1,
  94: 9.5,
  95: 8.9,
  96: 8.4,
  97: 7.8,
  98: 7.3,
  99: 6.8,
  100: 6.4,
}

export const NY_ESTATE_BRACKETS: Array<{ upTo: number; rate: number; base: number }> = [
  { upTo: 500_000, rate: 0.0306, base: 0 },
  { upTo: 1_000_000, rate: 0.05, base: 15_300 },
  { upTo: 1_500_000, rate: 0.055, base: 40_300 },
  { upTo: 2_100_000, rate: 0.065, base: 67_800 },
  { upTo: 2_600_000, rate: 0.08, base: 106_800 },
  { upTo: 3_100_000, rate: 0.088, base: 146_800 },
  { upTo: 3_600_000, rate: 0.096, base: 190_800 },
  { upTo: 4_100_000, rate: 0.104, base: 238_800 },
  { upTo: 5_100_000, rate: 0.112, base: 290_800 },
  { upTo: 6_100_000, rate: 0.12, base: 402_800 },
  { upTo: 7_100_000, rate: 0.128, base: 522_800 },
  { upTo: 8_100_000, rate: 0.136, base: 650_800 },
  { upTo: 9_100_000, rate: 0.144, base: 786_800 },
  { upTo: 10_100_000, rate: 0.152, base: 930_800 },
  { upTo: Number.POSITIVE_INFINITY, rate: 0.16, base: 1_082_800 },
]
