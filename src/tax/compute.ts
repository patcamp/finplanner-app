import type { FilingStatus, StateTaxPreset } from '../types/plan'
import {
  CA_STATE,
  CT_STATE,
  FEDERAL_2026,
  MA_STATE,
  NJ_STATE,
  NY_STATE,
  NYC_BRACKETS,
  filingKey,
  marginalBracketRate,
  realUnindexed,
  taxFromBrackets,
  type Bracket,
} from './tables'

export interface AnnualTaxInput {
  year: number
  yearsFromBase: number
  inflation: number
  filing: FilingStatus
  age: number
  partnerAge?: number
  wages: number
  selfEmployment: number
  k1Ordinary: number
  interest: number
  ordinaryDividends: number
  qualifiedDividends: number
  shortTermGains: number
  longTermGains: number
  capitalLossCarryforward: number
  iraDistributions: number
  rothConversions: number
  pension: number
  annuity: number
  rentalIncome: number
  rentalDepreciation: number
  socialSecurity: number
  qcd: number
  taxExemptInterest?: number
  itemize: boolean
  mortgageInterest: number
  charitableCash: number
  charitableProperty: number
  charitableCarryforward: number
  saltPaid: number
  qbi: number
  qbiWages: number
  qbiSstb: boolean
  isoBargainElement: number
  state: StateTaxPreset
  customStateRate: number
  nycResident: boolean
  lawChange: 'current' | 'salt_reverts_2030' | 'top_rate_396'
  medicarePeople: number
  irmaaLookbackMagi: number | null
}

export interface AnnualTaxResult {
  agi: number
  magi: number
  taxableIncome: number
  ordinaryTaxable: number
  taxableSocialSecurity: number
  deductionUsed: number
  itemized: boolean
  saltAllowed: number
  charitableAllowed: number
  qbiDeduction: number
  seniorDeduction: number
  federalOrdinary: number
  federalPreferential: number
  niit: number
  amt: number
  additionalMedicare: number
  fica: number
  selfEmploymentTax: number
  stateTax: number
  nycTax: number
  irmaa: number
  irmaaTier: number
  irmaaCliffWarning: boolean
  totalTax: number
  marginalOrdinaryRate: number
  effectiveRate: number
  bracketHeadroom: number
  capitalLossCarryforwardOut: number
  charitableCarryforwardOut: number
  pensionExclusion: number
}

function ordinaryBrackets(filing: FilingStatus, lawChange: AnnualTaxInput['lawChange']): Bracket[] {
  const key = filingKey(filing)
  const base: Bracket[] = FEDERAL_2026.ordinary[key].map((bracket) => ({
    upTo: bracket.upTo,
    rate: bracket.rate,
  }))
  if (lawChange === 'top_rate_396') {
    const last = base[base.length - 1]
    if (last) last.rate = 0.396
  }
  return base
}

export function taxableSocialSecurity(
  socialSecurity: number,
  otherIncome: number,
  filing: FilingStatus,
  yearsFromBase: number,
  inflation: number,
): number {
  const ss = Math.max(0, socialSecurity)
  if (ss <= 0) return 0
  const key = filingKey(filing)
  const first = realUnindexed(FEDERAL_2026.ssProvisional[key].first, yearsFromBase, inflation)
  const second = realUnindexed(FEDERAL_2026.ssProvisional[key].second, yearsFromBase, inflation)
  const combined = Math.max(0, otherIncome) + ss * 0.5
  if (combined <= first) return 0
  if (combined <= second) return Math.min(ss * 0.5, (combined - first) * 0.5)
  const lower = Math.min(ss * 0.5, (second - first) * 0.5)
  return Math.min(ss * 0.85, lower + (combined - second) * 0.85)
}

function preferentialTax(
  ordinaryTaxable: number,
  preferential: number,
  filing: FilingStatus,
): number {
  const amount = Math.max(0, preferential)
  if (amount <= 0) return 0
  const key = filingKey(filing)
  const { zero, fifteen } = FEDERAL_2026.ltcg[key]
  const start = Math.max(0, ordinaryTaxable)
  const end = start + amount
  const atFifteen = Math.max(0, Math.min(end, fifteen) - Math.max(start, zero))
  const atTwenty = Math.max(0, end - Math.max(start, fifteen))
  return atFifteen * 0.15 + atTwenty * 0.2
}

function saltCap(input: AnnualTaxInput, magi: number): number {
  const revert =
    input.lawChange === 'salt_reverts_2030' && input.year >= FEDERAL_2026.saltRevertYear
  if (revert || input.year >= FEDERAL_2026.saltRevertYear) return FEDERAL_2026.saltRevertCap
  const years = Math.max(0, input.year - 2026)
  const cap = FEDERAL_2026.saltCap * 1.01 ** Math.min(years, 3)
  const phaseStart = FEDERAL_2026.saltPhaseStart
  const reduced = cap - Math.max(0, magi - phaseStart) * FEDERAL_2026.saltPhaseRate
  return Math.max(FEDERAL_2026.saltFloor, Math.min(cap, reduced))
}

function seniorDeduction(input: AnnualTaxInput, magi: number): number {
  if (input.year > FEDERAL_2026.seniorDeductionLastYear) return 0
  let people = input.age >= 65 ? 1 : 0
  if (filingKey(input.filing) === 'married_joint' && (input.partnerAge ?? 0) >= 65) people += 1
  if (people === 0) return 0
  const start = FEDERAL_2026.seniorPhaseoutStart[filingKey(input.filing)]
  const raw = FEDERAL_2026.seniorDeduction * people
  return Math.max(0, raw - Math.max(0, magi - start) * FEDERAL_2026.seniorPhaseoutRate)
}

function qbiDeduction(input: AnnualTaxInput, taxableBeforeQbi: number): number {
  const qbi = Math.max(0, input.qbi)
  if (qbi <= 0) return 0
  const tentative = Math.min(qbi * FEDERAL_2026.qbiRate, Math.max(0, taxableBeforeQbi) * 0.2)
  const key = filingKey(input.filing)
  const threshold = FEDERAL_2026.qbiThreshold[key]
  const range = FEDERAL_2026.qbiPhaseRange[key]
  if (taxableBeforeQbi <= threshold) return tentative
  const wageLimit = Math.max(input.qbiWages * 0.5, input.qbiWages * 0.25)
  const limited = Math.min(tentative, wageLimit > 0 ? wageLimit : tentative)
  const excess = taxableBeforeQbi - threshold
  if (excess >= range) return input.qbiSstb ? 0 : limited
  const phase = excess / range
  if (input.qbiSstb) return tentative * (1 - phase)
  return tentative - (tentative - limited) * phase
}

function stateTable(state: StateTaxPreset) {
  if (state === 'nj') return NJ_STATE
  if (state === 'ct') return CT_STATE
  if (state === 'ca') return CA_STATE
  if (state === 'ma') return MA_STATE
  if (state === 'ny' || state === 'ny_nyc') return NY_STATE
  return null
}

function computeStateTax(
  input: AnnualTaxInput,
  federalAgi: number,
  pensionAndAnnuity: number,
): { stateTax: number; nycTax: number; pensionExclusion: number } {
  if (input.state === 'none' || input.state === 'fl' || input.state === 'tx') {
    return { stateTax: 0, nycTax: 0, pensionExclusion: 0 }
  }
  if (input.state === 'custom') {
    return {
      stateTax: Math.max(0, federalAgi) * Math.max(0, input.customStateRate),
      nycTax: 0,
      pensionExclusion: 0,
    }
  }
  const table = stateTable(input.state)
  if (!table) return { stateTax: 0, nycTax: 0, pensionExclusion: 0 }
  const key = filingKey(input.filing)
  let exclusion = 0
  if (input.state === 'ny' || input.state === 'ny_nyc') {
    const eligiblePeople =
      (input.age >= 59.5 ? 1 : 0) +
      (key === 'married_joint' && (input.partnerAge ?? 0) >= 59.5 ? 1 : 0)
    exclusion = Math.min(Math.max(0, pensionAndAnnuity), 20_000 * Math.max(1, eligiblePeople || 1))
    if (eligiblePeople === 0) exclusion = 0
  }
  const nyAgi = Math.max(0, federalAgi - exclusion)
  const deduction = table.standardDeduction[key]
  const taxable = Math.max(0, nyAgi - deduction)
  let stateTax = taxFromBrackets(taxable, table.brackets[key])
  if (table.millionaireSurtax && taxable > table.millionaireSurtax.threshold) {
    stateTax += (taxable - table.millionaireSurtax.threshold) * table.millionaireSurtax.rate
  }
  // NY supplemental tax recapture: above the recapture start, the benefit of lower
  // brackets phases out so high-income residents pay closer to the top rate on all income.
  if ((input.state === 'ny' || input.state === 'ny_nyc') && nyAgi > 107_650) {
    const topRate = marginalBracketRate(taxable, table.brackets[key])
    const flat = taxable * topRate
    const phase = Math.min(1, (nyAgi - 107_650) / 50_000)
    stateTax = stateTax + Math.max(0, flat - stateTax) * phase
  }
  let nycTax = 0
  if (input.state === 'ny_nyc' || input.nycResident) {
    nycTax = taxFromBrackets(taxable, NYC_BRACKETS[key])
  }
  return { stateTax, nycTax, pensionExclusion: exclusion }
}

function irmaaFromMagi(
  magi: number,
  filing: FilingStatus,
  people: number,
): { amount: number; tier: number } {
  if (people <= 0) return { amount: 0, tier: 0 }
  const key = filingKey(filing)
  const tiers =
    key === 'married_joint'
      ? [218_000, 274_000, 342_000, 410_000, 750_000]
      : [109_000, 137_000, 171_000, 205_000, 500_000]
  const monthly = [0, 95.7, 240.4, 385.0, 529.6, 578.0]
  let tier = 0
  for (let i = 0; i < tiers.length; i += 1) {
    if (magi > tiers[i]) tier = i + 1
  }
  return { amount: monthly[tier] * 12 * people, tier }
}

export function computeAnnualTax(input: AnnualTaxInput): AnnualTaxResult {
  const key = filingKey(input.filing)
  const lossCarry = Math.max(0, input.capitalLossCarryforward)
  const netShort = input.shortTermGains
  const netLong = input.longTermGains
  let capitalGain = netShort + netLong
  let capitalLossUsed = 0
  let capitalLossCarryforwardOut = 0
  if (capitalGain < 0) {
    capitalLossUsed = Math.min(FEDERAL_2026.capitalLossOrdinaryLimit, -capitalGain)
    capitalLossCarryforwardOut = Math.max(0, -capitalGain - capitalLossUsed)
    capitalGain = 0
  } else if (lossCarry > 0) {
    const applied = Math.min(lossCarry, capitalGain + FEDERAL_2026.capitalLossOrdinaryLimit)
    capitalLossUsed = Math.min(FEDERAL_2026.capitalLossOrdinaryLimit, Math.max(0, applied - capitalGain))
    capitalGain = Math.max(0, capitalGain - applied)
    capitalLossCarryforwardOut = lossCarry - applied
  }

  const preferential = Math.max(0, Math.min(capitalGain, Math.max(0, netLong))) + Math.max(0, input.qualifiedDividends)
  const ordinaryCapital = Math.max(0, capitalGain - Math.max(0, netLong))
  const seBase = Math.max(0, input.selfEmployment) * FEDERAL_2026.seNetEarningsFactor
  const wageBase = FEDERAL_2026.ssWageBase
  const fica =
    Math.min(Math.max(0, input.wages), wageBase) * FEDERAL_2026.ssEmployeeRate +
    Math.max(0, input.wages) * FEDERAL_2026.medicareEmployeeRate
  const selfEmploymentTax =
    Math.min(seBase, wageBase) * FEDERAL_2026.ssEmployeeRate * 2 +
    seBase * FEDERAL_2026.medicareEmployeeRate * 2
  const halfSe = selfEmploymentTax * 0.5

  const earned = Math.max(0, input.wages) + seBase
  const additionalThreshold = realUnindexed(
    FEDERAL_2026.additionalMedicareThreshold[key],
    input.yearsFromBase,
    input.inflation,
  )
  const additionalMedicare =
    Math.max(0, earned - additionalThreshold) * FEDERAL_2026.additionalMedicareRate

  const pension = Math.max(0, input.pension) + Math.max(0, input.annuity)
  const rental = Math.max(0, input.rentalIncome) - Math.max(0, input.rentalDepreciation)
  const ira = Math.max(0, input.iraDistributions - Math.max(0, input.qcd))
  const otherOrdinary =
    Math.max(0, input.interest) +
    Math.max(0, input.ordinaryDividends) +
    ordinaryCapital +
    Math.max(0, input.k1Ordinary) +
    rental +
    ira +
    Math.max(0, input.rothConversions) +
    pension +
    Math.max(0, input.wages) +
    Math.max(0, input.selfEmployment) -
    halfSe -
    capitalLossUsed

  const taxableSs = taxableSocialSecurity(
    input.socialSecurity,
    otherOrdinary,
    input.filing,
    input.yearsFromBase,
    input.inflation,
  )
  const agi = Math.max(0, otherOrdinary + taxableSs + preferential)
  const magi = agi + Math.max(0, input.taxExemptInterest ?? 0)

  const saltAllowed = Math.min(Math.max(0, input.saltPaid), saltCap(input, magi))
  const charitableRoomCash = agi * FEDERAL_2026.charitableCashAgiLimit
  const charitableRoomProperty = agi * FEDERAL_2026.charitablePropertyAgiLimit
  const charitableGross =
    Math.min(Math.max(0, input.charitableCash), charitableRoomCash) +
    Math.min(Math.max(0, input.charitableProperty), charitableRoomProperty) +
    Math.max(0, input.charitableCarryforward)
  const charitableFloor = agi * FEDERAL_2026.charitableAgiFloor
  const charitableAllowed = Math.max(0, charitableGross - charitableFloor)
  const charitableCarryforwardOut = Math.max(
    0,
    Math.max(0, input.charitableCash) +
      Math.max(0, input.charitableProperty) +
      Math.max(0, input.charitableCarryforward) -
      charitableGross,
  )

  const itemizedTotal =
    saltAllowed + Math.max(0, input.mortgageInterest) + charitableAllowed
  let standard = FEDERAL_2026.standardDeduction[key]
  if (input.age >= 65) standard += FEDERAL_2026.additionalStandard65[key]
  if (key === 'married_joint' && (input.partnerAge ?? 0) >= 65) {
    standard += FEDERAL_2026.additionalStandard65.married_joint
  }
  const itemized = input.itemize && itemizedTotal > standard
  const baseDeduction = itemized ? itemizedTotal : standard
  const senior = seniorDeduction(input, magi)
  const taxableBeforeQbi = Math.max(0, agi - baseDeduction - senior)
  const qbi = qbiDeduction(input, taxableBeforeQbi)
  const taxableIncome = Math.max(0, taxableBeforeQbi - qbi)
  const ordinaryTaxable = Math.max(0, taxableIncome - preferential)
  const brackets = ordinaryBrackets(input.filing, input.lawChange)
  const federalOrdinary = taxFromBrackets(ordinaryTaxable, brackets)
  const federalPreferential = preferentialTax(ordinaryTaxable, preferential, input.filing)

  const niitThreshold = realUnindexed(
    FEDERAL_2026.niitThreshold[key],
    input.yearsFromBase,
    input.inflation,
  )
  const nii =
    Math.max(0, input.interest) +
    Math.max(0, input.ordinaryDividends) +
    Math.max(0, input.qualifiedDividends) +
    Math.max(0, capitalGain) +
    Math.max(0, rental)
  const niit =
    Math.max(0, Math.min(Math.max(0, magi - niitThreshold), nii)) * FEDERAL_2026.niitRate

  const amtExemptionBase = FEDERAL_2026.amtExemption[key]
  const amtPhase = FEDERAL_2026.amtPhaseStart[key]
  // Form 6251: start from taxable income, add back the standard deduction when it
  // was used, add back SALT when itemizing, and add the ISO bargain element.
  // The senior deduction and the QBI deduction stay in AMTI.
  const standardAddBack = itemized ? 0 : standard
  const amti = Math.max(
    0,
    taxableIncome + standardAddBack + (itemized ? saltAllowed : 0) + Math.max(0, input.isoBargainElement),
  )
  const exemption = Math.max(
    0,
    amtExemptionBase - Math.max(0, amti - amtPhase) * FEDERAL_2026.amtPhaseRate,
  )
  const amtBase = Math.max(0, amti - exemption)
  const amtPreferential = Math.min(Math.max(0, preferential), amtBase)
  const amtOrdinary = Math.max(0, amtBase - amtPreferential)
  const amtOrdinaryTax =
    Math.min(amtOrdinary, FEDERAL_2026.amtRateBreak) * 0.26 +
    Math.max(0, amtOrdinary - FEDERAL_2026.amtRateBreak) * 0.28
  const amtAllOrdinaryTax =
    Math.min(amtBase, FEDERAL_2026.amtRateBreak) * 0.26 +
    Math.max(0, amtBase - FEDERAL_2026.amtRateBreak) * 0.28
  // Form 6251 Part III keeps the 0/15/20% rates on long-term gains and qualified dividends.
  const amtTentative = Math.min(
    amtAllOrdinaryTax,
    amtOrdinaryTax + preferentialTax(amtOrdinary, amtPreferential, input.filing),
  )
  const regularIncomeTax = federalOrdinary + federalPreferential
  const amt = Math.max(0, amtTentative - regularIncomeTax)

  const state = computeStateTax(input, agi, pension)
  const lookback = input.irmaaLookbackMagi ?? magi
  const irmaa = irmaaFromMagi(lookback, input.filing, input.medicarePeople)
  const nextTierMagi = (() => {
    const tiers =
      key === 'married_joint'
        ? [218_000, 274_000, 342_000, 410_000, 750_000]
        : [109_000, 137_000, 171_000, 205_000, 500_000]
    return tiers.find((tier) => lookback <= tier) ?? Number.POSITIVE_INFINITY
  })()

  const totalTax =
    federalOrdinary +
    federalPreferential +
    niit +
    amt +
    additionalMedicare +
    fica +
    selfEmploymentTax +
    state.stateTax +
    state.nycTax +
    irmaa.amount

  const nextBracket = brackets.find((bracket) => ordinaryTaxable < bracket.upTo)
  const bracketHeadroom = nextBracket ? Math.max(0, nextBracket.upTo - ordinaryTaxable) : 0
  const grossIncome = Math.max(1, agi)

  return {
    agi,
    magi,
    taxableIncome,
    ordinaryTaxable,
    taxableSocialSecurity: taxableSs,
    deductionUsed: baseDeduction + senior + qbi,
    itemized,
    saltAllowed,
    charitableAllowed,
    qbiDeduction: qbi,
    seniorDeduction: senior,
    federalOrdinary,
    federalPreferential,
    niit,
    amt,
    additionalMedicare,
    fica,
    selfEmploymentTax,
    stateTax: state.stateTax,
    nycTax: state.nycTax,
    irmaa: irmaa.amount,
    irmaaTier: irmaa.tier,
    irmaaCliffWarning: Number.isFinite(nextTierMagi) && nextTierMagi - lookback < 15_000,
    totalTax,
    marginalOrdinaryRate: marginalBracketRate(ordinaryTaxable + 1, brackets),
    effectiveRate: totalTax / grossIncome,
    bracketHeadroom,
    capitalLossCarryforwardOut,
    charitableCarryforwardOut,
    pensionExclusion: state.pensionExclusion,
  }
}

export function emptyTaxInput(partial: Partial<AnnualTaxInput> = {}): AnnualTaxInput {
  return {
    year: 2026,
    yearsFromBase: 0,
    inflation: 0.025,
    filing: 'married_joint',
    age: 66,
    wages: 0,
    selfEmployment: 0,
    k1Ordinary: 0,
    interest: 0,
    ordinaryDividends: 0,
    qualifiedDividends: 0,
    shortTermGains: 0,
    longTermGains: 0,
    capitalLossCarryforward: 0,
    iraDistributions: 0,
    rothConversions: 0,
    pension: 0,
    annuity: 0,
    rentalIncome: 0,
    rentalDepreciation: 0,
    socialSecurity: 0,
    qcd: 0,
    itemize: false,
    mortgageInterest: 0,
    charitableCash: 0,
    charitableProperty: 0,
    charitableCarryforward: 0,
    saltPaid: 0,
    qbi: 0,
    qbiWages: 0,
    qbiSstb: false,
    isoBargainElement: 0,
    state: 'none',
    customStateRate: 0,
    nycResident: false,
    lawChange: 'current',
    medicarePeople: 0,
    irmaaLookbackMagi: null,
    ...partial,
  }
}
