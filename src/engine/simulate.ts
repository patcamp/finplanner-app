import { RISK_MODELS, advisoryFeeAmount } from '../data/allocation'
import {
  TARGET_FUNDED_SHARE,
  householdHorizonAge,
  householdSavingsEndAge,
  meetingYear,
  partnerMember,
  primaryMember,
  retirementSpending,
  SUPPORTED_SPENDING_BOUND,
} from '../data/defaults'
import type { Assumptions, Plan, Scenario, WithdrawalStrategy } from '../types/plan'
import type {
  CashFlowYear,
  ConfidenceBandPoint,
  KeyDriver,
  ResultSummary,
  StrategyComparisonRow,
  SupportedSpendingResult,
  TrajectoryPoint,
} from '../types/result'
import { investableValue, netWorthSummary } from './balanceSheet'
import {
  extraGoalWithdrawals,
  incomeBreakdown,
  livingSpending,
  survivorFactor,
  type CashFlowContext,
} from './cashflow'
import { computeEstateTax, filingForPlan, type EstateBreakdown } from './estate'
import { migratePlanShape } from './migrate'
import { percentile, sortedCopy } from './percentiles'
import { createRng, drawNormal } from './rng'
import { applyScenario, buildBehavioralDelta, clonePlan } from './scenarios'
import {
  birthYearFromAge,
  qcdAllowed,
  requiredMinimumDistribution,
  roomInBracket,
} from './tax'
import { computeAnnualTax, emptyTaxInput } from '../tax'
import {
  sleeveTotal,
  sleevesFromPlan,
  withdrawFromSleeves,
  type SleeveBalances,
} from './withdrawals'

export const DEFAULT_TRIALS = 1000
export const DEFAULT_SEED = 20261220
const DRIVER_TRIALS = 32
const SEARCH_TRIALS = 1000

export interface SimulationOptions {
  trials?: number
  seed?: number
  includeDrivers?: boolean
  includeSupportedSpending?: boolean
  includeCashFlow?: boolean
  includeComparisons?: boolean
}

interface ResolvedInputs {
  plan: Plan
  currentAge: number
  retirementAge: number
  savingsUntilAge: number
  longevityAge: number
  startingPortfolio: number
  annualSavings: number
  retirementSpending: number
  assumptions: Assumptions
}

interface YearDetail {
  withdrawal: number
  contribution: number
  tax: number
  federal: number
  state: number
  niit: number
  irmaa: number
  rmd: number
  qcd: number
  conversion: number
  gains: number
  ending: number
  unmet: number
  magi: number
  agi: number
  taxableIncome: number
  marginalRate: number
  effectiveRate: number
  bracketHeadroom: number
  irmaaTier: number
  amt: number
  filing: string
  capitalLossOut: number
  charitableOut: number
}

interface PathResult {
  values: number[]
  depleted: boolean
  depletionAge: number | null
  years: YearDetail[]
  lifetimeTaxes: number
  irmaaTotal: number
  endingSleeves: SleeveBalances
}

const DOWNTURN_RETURNS = [-0.15, -0.08, 0.02]
const CRASH_2008 = [-0.37, 0.12, 0.08]
const INFLATION_1970S = [-0.08, -0.04, 0.01, -0.02, 0.03, 0.02, 0.01, 0.04]

function cloneAssumptions(assumptions: Assumptions): Assumptions {
  return { ...assumptions }
}

function prepared(plan: Plan): Plan {
  return migratePlanShape(plan)
}

export function resolveInputs(plan: Plan): ResolvedInputs {
  const ready = prepared(plan)
  const member = primaryMember(ready)
  const currentAge = Math.round(member.current_age)
  const retirementAge = Math.round(member.retirement_age ?? 65)
  const longevityAge = householdHorizonAge(ready)

  return {
    plan: ready,
    currentAge,
    retirementAge: Math.max(retirementAge, currentAge),
    savingsUntilAge: Math.max(householdSavingsEndAge(ready), currentAge),
    longevityAge: Math.max(longevityAge, currentAge + 1),
    startingPortfolio: Math.max(0, investableValue(ready)),
    annualSavings: Math.max(0, ready.annual_savings),
    retirementSpending: Math.max(0, retirementSpending(ready)),
    assumptions: cloneAssumptions(ready.assumptions),
  }
}

function cashContext(inputs: ResolvedInputs): CashFlowContext {
  return {
    plan: inputs.plan,
    currentAge: inputs.currentAge,
    retirementAge: inputs.retirementAge,
    savingsUntilAge: inputs.savingsUntilAge,
    longevityAge: inputs.longevityAge,
    annualSavings: inputs.annualSavings,
    inflation: inputs.assumptions.inflation,
  }
}

function growSleeves(
  sleeves: SleeveBalances,
  annualReturn: number,
  fee: number,
  inflation: number,
  _assetLocation = false,
): void {
  const growth = Math.max(0, 1 + annualReturn)
  const feeFactor = Math.max(0, 1 - fee)
  const apply = (value: number, cashLike = false) =>
    Math.max(0, value * (cashLike ? 1 : growth) * feeFactor)
  // Cost basis is a nominal figure. In today's dollars it shrinks with inflation
  // and does not rise just because the market value rose.
  const basisDeflator = 1 / (1 + Math.max(0, inflation))

  sleeves.cash = apply(sleeves.cash, true)
  sleeves.taxable = apply(sleeves.taxable)
  sleeves.taxableBasis = Math.min(sleeves.taxable, Math.max(0, sleeves.taxableBasis) * basisDeflator)
  sleeves.traditional = apply(sleeves.traditional)
  sleeves.roth = apply(sleeves.roth)
  sleeves.rothUnseasoned = apply(sleeves.rothUnseasoned ?? 0)
  sleeves.hsa = apply(sleeves.hsa)
  sleeves.college = apply(sleeves.college)
  sleeves.concentrated = apply(sleeves.concentrated)
  sleeves.concentratedBasis = Math.min(
    sleeves.concentrated,
    Math.max(0, sleeves.concentratedBasis) * basisDeflator,
  )
  sleeves.alternatives = apply(sleeves.alternatives)
}

function partnerAgeAt(plan: Plan, primaryAge: number): number | undefined {
  const partner = partnerMember(plan)
  if (!partner) return undefined
  return partner.current_age + (primaryAge - primaryMember(plan).current_age)
}

function diversifyConcentrated(
  plan: Plan,
  sleeves: SleeveBalances,
  age: number,
): number {
  let gains = 0
  for (const position of plan.concentrated_positions ?? []) {
    if (position.diversify_years <= 0) continue
    if (age < position.diversify_start_age) continue
    if (age >= position.diversify_start_age + position.diversify_years) continue
    const remainingYears = position.diversify_start_age + position.diversify_years - age
    const sale = sleeves.concentrated / Math.max(1, remainingYears)
    if (sale <= 0 || sleeves.concentrated <= 0) continue
    const basisRatio = Math.min(1, sleeves.concentratedBasis / sleeves.concentrated)
    const basis = sale * basisRatio
    gains += Math.max(0, sale - basis)
    sleeves.concentrated -= sale
    sleeves.concentratedBasis = Math.max(0, sleeves.concentratedBasis - basis)
    sleeves.taxable += sale
    sleeves.taxableBasis += sale
  }
  return gains
}

function applyAlternatives(plan: Plan, sleeves: SleeveBalances, age: number, yearIndex: number): number {
  let cashNeed = 0
  for (const fund of plan.alternatives ?? []) {
    if (yearIndex < fund.call_years_remaining) {
      const call = Math.min(fund.annual_capital_call, fund.unfunded_commitment)
      cashNeed += call
      sleeves.alternatives += call
    }
    if (age >= fund.distribution_start_age) {
      const dist = Math.min(sleeves.alternatives, Math.max(0, fund.annual_distribution))
      sleeves.alternatives -= dist
      sleeves.cash += dist
    }
  }
  return cashNeed
}

function liabilityCost(plan: Plan, age: number): number {
  let cost = 0
  for (const liability of plan.liabilities ?? []) {
    if ((liability.balance ?? 0) <= 0) continue
    if (liability.payoff_age != null && age > liability.payoff_age) continue
    if (liability.annual_payment != null) cost += Math.max(0, liability.annual_payment)
    else cost += Math.max(0, liability.balance) * Math.max(0, liability.rate ?? 0)
  }
  return cost
}

function insurancePremiums(plan: Plan): number {
  return (plan.insurance ?? []).reduce((sum, policy) => sum + Math.max(0, policy.annual_premium), 0)
}

function insurancePayout(plan: Plan, age: number): number {
  const deathAge = (() => {
    const partner = partnerMember(plan)
    const primary = primaryMember(plan)
    if (!partner) return primary.longevity_age ?? plan.assumptions.longevity_default
    const primaryDeath = primary.longevity_age ?? plan.assumptions.longevity_default
    const partnerDeath =
      primary.current_age +
      ((partner.longevity_age ?? plan.assumptions.longevity_default) - partner.current_age)
    return Math.min(primaryDeath, partnerDeath)
  })()
  if (age !== deathAge + 1 && age !== deathAge) return 0
  // Pay in the first survivor year.
  if (age !== deathAge + 1 && survivorFactor(plan, age) === 1) return 0
  if (survivorFactor(plan, age) === 1 && age !== deathAge) return 0
  let payout = 0
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  const primaryDead = age > (primary.longevity_age ?? plan.assumptions.longevity_default)
  const partnerDead = partner
    ? partner.current_age + (age - primary.current_age) >
      (partner.longevity_age ?? plan.assumptions.longevity_default)
    : false
  for (const policy of plan.insurance ?? []) {
    if (policy.insured === 'primary' && primaryDead) payout += Math.max(0, policy.death_benefit)
    if (policy.insured === 'spouse' && partnerDead) payout += Math.max(0, policy.death_benefit)
  }
  return payout
}

function ltcCost(plan: Plan, age: number): number {
  if (plan.assumptions.behavioral_case !== 'long_term_care') return 0
  const start = plan.stress.ltc_start_age
  const end = start + plan.stress.ltc_duration_years - 1
  if (age < start || age > end) return 0
  return Math.max(0, plan.stress.ltc_annual_cost)
}

function stressStartYearIndex(inputs: ResolvedInputs): number {
  if (!inputs.assumptions.sequence_stress_enabled) return Number.POSITIVE_INFINITY
  if (inputs.assumptions.sequence_stress_start === 'plan_start') return 0
  return Math.max(0, inputs.retirementAge - inputs.currentAge)
}

function applyDrawdownIfNeeded(
  inputs: ResolvedInputs,
  sleeves: SleeveBalances,
  yearIndex: number,
): void {
  const start = stressStartYearIndex(inputs)
  const kind = inputs.assumptions.behavioral_case
  const openingDrop =
    yearIndex === 0 && (inputs.assumptions.opening_drawdown ?? 0) > 0
      ? inputs.assumptions.opening_drawdown ?? 0
      : 0
  if (openingDrop > 0) {
    const factor = Math.max(0, 1 - openingDrop)
    sleeves.cash *= factor
    sleeves.taxable *= factor
    sleeves.traditional *= factor
    sleeves.roth *= factor
    sleeves.hsa *= factor
    sleeves.college *= factor
    sleeves.concentrated *= factor
    sleeves.alternatives *= factor
  }
  if (yearIndex !== start) return
  if (kind === 'cash_after_drop') {
    const drawdown = inputs.assumptions.sequence_stress_drawdown ?? 0
    const factor = Math.max(0, 1 - drawdown)
    sleeves.cash *= factor
    sleeves.taxable *= factor
    sleeves.traditional *= factor
    sleeves.roth *= factor
    sleeves.hsa *= factor
    sleeves.college *= factor
    sleeves.concentrated *= factor
    sleeves.alternatives *= factor
  }
  if (kind === 'concentrated_drawdown') {
    sleeves.concentrated *= 0.5
  }
}

function returnForYear(
  inputs: ResolvedInputs,
  yearIndex: number,
  marketReturn: number,
): number {
  const kind = inputs.assumptions.behavioral_case
  const start = stressStartYearIndex(inputs)
  if (kind === 'retirement_downturn') {
    const offset = yearIndex - start
    if (offset >= 0 && offset < DOWNTURN_RETURNS.length) return DOWNTURN_RETURNS[offset]
  }
  if (kind === 'crash_2008') {
    const offset = yearIndex - start
    if (offset >= 0 && offset < CRASH_2008.length) return CRASH_2008[offset]
  }
  if (kind === 'inflation_1970s') {
    const offset = yearIndex - start
    if (offset >= 0 && offset < INFLATION_1970S.length) return INFLATION_1970S[offset]
  }
  if (!inputs.assumptions.sequence_stress_enabled) return marketReturn
  const stressYears = inputs.assumptions.sequence_stress_years ?? 0
  if (yearIndex >= start && yearIndex < start + stressYears) {
    return inputs.assumptions.sequence_stress_return ?? 0
  }
  return marketReturn
}

function ownerBirthYear(plan: Plan, role: 'primary' | 'partner'): number {
  const member =
    role === 'primary' ? primaryMember(plan) : partnerMember(plan) ?? primaryMember(plan)
  return member.birth_year ?? birthYearFromAge(member.current_age, meetingYear(plan))
}

function rmdForYear(plan: Plan, sleeves: SleeveBalances, primaryAge: number): number {
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  const primaryOwnerAge = primaryAge
  const partnerOwnerAge = partner
    ? partner.current_age + (primaryAge - primary.current_age)
    : 0
  // Split traditional balance by owner tags when possible; otherwise assign to primary.
  let primaryShare = 0
  let spouseShare = 0
  const accounts = plan.accounts ?? []
  const traditionalAccounts = accounts.filter((account) => account.type === 'traditional')
  const tagged = traditionalAccounts.reduce((sum, account) => sum + account.current_value, 0)
  if (tagged > 0) {
    for (const account of traditionalAccounts) {
      if (account.owner === 'spouse') spouseShare += account.current_value
      else primaryShare += account.current_value
    }
    const scale = sleeves.traditional / tagged
    primaryShare *= scale
    spouseShare *= scale
  } else {
    primaryShare = sleeves.traditional
  }

  let rmd = 0
  if (primaryAge <= (primary.longevity_age ?? plan.assumptions.longevity_default)) {
    rmd += requiredMinimumDistribution(primaryShare, primaryOwnerAge, ownerBirthYear(plan, 'primary'))
  }
  if (
    partner &&
    partnerOwnerAge <= (partner.longevity_age ?? plan.assumptions.longevity_default)
  ) {
    rmd += requiredMinimumDistribution(spouseShare, partnerOwnerAge, ownerBirthYear(plan, 'partner'))
  }
  return Math.min(sleeves.traditional, rmd)
}

interface YearTaxState {
  wages: number
  pension: number
  socialSecurity: number
  otherOrdinary: number
  ira: number
  conversion: number
  qcd: number
  gains: number
  capitalLossCarryforward?: number
  charitableCarryforward?: number
}

const taxCache = new Map<string, ReturnType<typeof computeAnnualTax>>()

function cachedAnnualTax(input: Parameters<typeof emptyTaxInput>[0]): ReturnType<typeof computeAnnualTax> {
  const filled = emptyTaxInput(input)
  const key = [
    filled.year,
    filled.filing,
    filled.age,
    filled.partnerAge ?? 0,
    filled.wages.toFixed(2),
    filled.k1Ordinary.toFixed(2),
    filled.pension.toFixed(2),
    filled.socialSecurity.toFixed(2),
    filled.iraDistributions.toFixed(2),
    filled.rothConversions.toFixed(2),
    filled.qcd.toFixed(2),
    filled.longTermGains.toFixed(2),
    filled.rentalIncome.toFixed(2),
    filled.itemize ? 1 : 0,
    filled.mortgageInterest.toFixed(2),
    filled.charitableProperty.toFixed(2),
    filled.saltPaid.toFixed(2),
    filled.qbi.toFixed(2),
    filled.state,
    filled.lawChange,
    filled.medicarePeople,
    filled.irmaaLookbackMagi == null ? 'na' : filled.irmaaLookbackMagi.toFixed(2),
  ].join('|')
  const hit = taxCache.get(key)
  if (hit) return hit
  const computed = computeAnnualTax(filled)
  if (taxCache.size > 20_000) taxCache.clear()
  taxCache.set(key, computed)
  return computed
}

function taxForYear(
  plan: Plan,
  age: number,
  state: YearTaxState,
  lookbackMagi: number | null = null,
): {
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
} & {
  detail: ReturnType<typeof computeAnnualTax>
  filing: string
} {
  const survivor = survivorFactor(plan, age) < 1
  const deathAge = firstDeathAge(plan)
  const yearsSinceDeath = deathAge == null ? 0 : Math.max(0, age - deathAge)
  const filing = filingForPlan(plan, survivor, yearsSinceDeath)
  const year = meetingYear(plan) + Math.max(0, age - Math.round(primaryMember(plan).current_age))
  const retired = age >= Math.round(primaryMember(plan).retirement_age ?? 65)
  const statePreset =
    retired && plan.tax.retirement_state ? plan.tax.retirement_state : plan.tax.state_preset
  const rental = (plan.real_estate ?? [])
    .filter((item) => item.kind === 'rental')
    .reduce((sum, item) => sum + Math.max(0, item.annual_net_income), 0)
  const k1 = (plan.businesses ?? []).reduce((sum, item) => sum + Math.max(0, item.annual_income), 0)
  const mortgage = (plan.liabilities ?? [])
    .filter((item) => item.type === 'mortgage')
    .reduce((sum, item) => sum + Math.max(0, item.balance) * Math.max(0, item.rate ?? 0), 0)
  const detail = cachedAnnualTax({
      year,
      yearsFromBase: Math.max(0, year - 2026),
      inflation: plan.assumptions.inflation,
      filing,
      age,
      partnerAge: partnerAgeAt(plan, age),
      wages: state.wages,
      k1Ordinary: Math.max(0, state.otherOrdinary - rental - k1) + k1,
      rentalIncome: rental,
      rentalDepreciation: rental * 0.15,
      pension: state.pension,
      socialSecurity: state.socialSecurity,
      iraDistributions: state.ira,
      rothConversions: state.conversion,
      qcd: state.qcd,
      longTermGains: state.gains,
      capitalLossCarryforward: state.capitalLossCarryforward ?? 0,
      charitableCarryforward: state.charitableCarryforward ?? 0,
      itemize: plan.tax.itemize || mortgage > 0 || plan.charitable.daf_annual > 0,
      mortgageInterest: plan.tax.mortgage_interest || mortgage,
      charitableCash: plan.tax.charitable_cash,
      charitableProperty: plan.charitable.daf_appreciated_stock ? plan.charitable.daf_annual : 0,
      saltPaid: 0,
      qbi: k1,
      qbiWages: 0,
      qbiSstb: false,
      state: statePreset,
      customStateRate: plan.tax.state_ordinary_rate,
      nycResident: statePreset === 'ny_nyc',
      lawChange: plan.tax.law_change ?? 'current',
      medicarePeople: age >= 65 ? (survivor || !partnerMember(plan) ? 1 : 2) : 0,
      irmaaLookbackMagi: lookbackMagi,
    })
  const saltPaid = detail.stateTax + detail.nycTax
  const withSalt =
    saltPaid > 0 && (plan.tax.itemize || mortgage > 0 || plan.charitable.daf_annual > 0)
      ? cachedAnnualTax({
            year,
            yearsFromBase: Math.max(0, year - 2026),
            inflation: plan.assumptions.inflation,
            filing,
            age,
            partnerAge: partnerAgeAt(plan, age),
            wages: state.wages,
            k1Ordinary: Math.max(0, state.otherOrdinary - rental - k1) + k1,
            rentalIncome: rental,
            rentalDepreciation: rental * 0.15,
            pension: state.pension,
            socialSecurity: state.socialSecurity,
            iraDistributions: state.ira,
            rothConversions: state.conversion,
            qcd: state.qcd,
            longTermGains: state.gains,
            capitalLossCarryforward: state.capitalLossCarryforward ?? 0,
            charitableCarryforward: state.charitableCarryforward ?? 0,
            itemize: true,
            mortgageInterest: plan.tax.mortgage_interest || mortgage,
            charitableCash: plan.tax.charitable_cash,
            charitableProperty: plan.charitable.daf_appreciated_stock ? plan.charitable.daf_annual : 0,
            saltPaid,
            qbi: k1,
            state: statePreset,
            customStateRate: plan.tax.state_ordinary_rate,
            nycResident: statePreset === 'ny_nyc',
            lawChange: plan.tax.law_change ?? 'current',
            medicarePeople: age >= 65 ? (survivor || !partnerMember(plan) ? 1 : 2) : 0,
            irmaaLookbackMagi: lookbackMagi,
          })
      : detail
  return {
    agi: withSalt.agi,
    taxableIncome: withSalt.taxableIncome,
    ordinaryTaxable: withSalt.ordinaryTaxable,
    taxableSocialSecurity: withSalt.taxableSocialSecurity,
    federalOrdinary: withSalt.federalOrdinary,
    federalLtcg: withSalt.federalPreferential,
    niit: withSalt.niit,
    stateTax: withSalt.stateTax + withSalt.nycTax,
    irmaa: withSalt.irmaa,
    totalTax: withSalt.totalTax,
    magi: withSalt.magi,
    qcdApplied: Math.min(Math.max(0, state.qcd), Math.max(0, state.ira)),
    detail: withSalt,
    filing,
  }
}

function firstDeathAge(plan: Plan): number | null {
  const partner = partnerMember(plan)
  if (!partner) return null
  const primary = primaryMember(plan)
  const primaryDeath = primary.longevity_age ?? plan.assumptions.longevity_default
  const partnerDeath =
    primary.current_age +
    ((partner.longevity_age ?? plan.assumptions.longevity_default) - partner.current_age)
  return Math.min(primaryDeath, partnerDeath)
}

function stepYear(
  inputs: ResolvedInputs,
  sleeves: SleeveBalances,
  age: number,
  yearIndex: number,
  annualReturn: number,
  lookbackMagi: number | null = null,
  carry: { capitalLoss: number; charitable: number } = { capitalLoss: 0, charitable: 0 },
): YearDetail {
  const plan = inputs.plan
  applyDrawdownIfNeeded(inputs, sleeves, yearIndex)
  const feeRate =
    sleeveTotal(sleeves) > 0
      ? advisoryFeeAmount(sleeveTotal(sleeves), plan.allocation.advisory_fee_tiers) /
        sleeveTotal(sleeves)
      : 0
  growSleeves(sleeves, annualReturn, feeRate, inputs.assumptions.inflation, plan.tax.asset_location)
  let harvestedLoss = 0
  if (plan.tax.tax_loss_harvest && annualReturn < 0 && sleeves.taxable > 0) {
    const underwater = Math.max(0, sleeves.taxableBasis - sleeves.taxable)
    const lotLoss = sleeves.taxable * Math.min(0.2, -annualReturn) * 0.35
    harvestedLoss = Math.max(underwater, lotLoss)
    // Wash-sale intent: harvested lots are replaced and basis is reset to current market value.
    sleeves.taxableBasis = sleeves.taxable
  }

  const payout = insurancePayout(plan, age)
  if (payout > 0) sleeves.cash += payout

  const callNeed = applyAlternatives(plan, sleeves, age, yearIndex)
  const gainsFromSale = diversifyConcentrated(plan, sleeves, age)
  let taxableInterest = 0
  if (!plan.tax.asset_location && annualReturn > 0 && sleeves.taxable > 0) {
    const bondShare = 1 - (RISK_MODELS[plan.allocation.risk_model]?.equity_share ?? 0.6)
    taxableInterest = sleeves.taxable * (annualReturn / (1 + annualReturn)) * bondShare
    sleeves.taxableBasis = Math.min(sleeves.taxable, sleeves.taxableBasis + taxableInterest)
  }
  let nuaOrdinary = 0
  if (plan.tax.nua_election && age === inputs.retirementAge) {
    for (const account of plan.accounts ?? []) {
      const basis = Math.max(0, account.employer_stock_basis ?? 0)
      if (account.type !== 'traditional' || basis <= 0) continue
      const stockValue = Math.min(
        sleeves.traditional,
        Math.max(basis, account.employer_stock_value ?? basis),
      )
      if (stockValue <= 0) continue
      sleeves.traditional -= stockValue
      sleeves.taxable += stockValue
      sleeves.taxableBasis += Math.min(basis, stockValue)
      nuaOrdinary += Math.min(basis, stockValue)
    }
  }

  const income = incomeBreakdown(plan, age, yearIndex, inputs.assumptions.inflation)
  const spendingNeed =
    (age >= inputs.retirementAge ? livingSpending(plan, age, inputs.retirementAge) : 0) +
    extraGoalWithdrawals(plan, age, inputs.longevityAge) +
    ltcCost(plan, age) +
    liabilityCost(plan, age) +
    insurancePremiums(plan) +
    Math.max(0, plan.charitable.daf_annual) +
    (plan.charitable.crt_enabled && yearIndex === 0 ? Math.max(0, plan.charitable.crt_funding) : 0) +
    callNeed

  const savings =
    age < inputs.savingsUntilAge
      ? inputs.annualSavings / (1 + inputs.assumptions.inflation) ** yearIndex
      : 0
  if (savings > 0) {
    sleeves.taxable += savings
    sleeves.taxableBasis += savings
  }

  const rmd = rmdForYear(plan, sleeves, age)
  const qcdRequest = plan.charitable.qcd_annual
  const ownerAge = age
  const qcd = qcdAllowed(ownerAge, qcdRequest, sleeves.traditional)
  const rmdTaxable = Math.max(0, rmd - qcd)
  if (qcd > 0) sleeves.traditional = Math.max(0, sleeves.traditional - qcd)
  if (rmdTaxable > 0) {
    sleeves.traditional = Math.max(0, sleeves.traditional - rmdTaxable)
    sleeves.cash += rmdTaxable
  }

  let conversion = 0
  if (
    plan.roth_conversion.enabled &&
    age >= plan.roth_conversion.start_age &&
    age <= plan.roth_conversion.end_age &&
    sleeves.traditional > 0
  ) {
    const preview = taxForYear(plan, age, {
      wages: income.salary,
      pension: income.pension,
      socialSecurity: income.social_security,
      otherOrdinary: income.other_income,
      ira: rmdTaxable,
      conversion: 0,
      qcd,
      gains: gainsFromSale,
      capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
      charitableCarryforward: carry.charitable,
    }, lookbackMagi)
    const room = roomInBracket(
      preview.ordinaryTaxable,
      filingForPlan(plan, survivorFactor(plan, age) < 1),
      plan.roth_conversion.target_bracket,
    )
    conversion = Math.min(sleeves.traditional, Number.isFinite(room) ? room : 0)
    if (conversion > 0) {
      sleeves.traditional -= conversion
      sleeves.roth += conversion
    sleeves.rothUnseasoned = (sleeves.rothUnseasoned ?? 0) + conversion
    }
  }

  const portfolioIncome =
    income.social_security +
    income.pension +
    income.other_income +
    (age >= inputs.retirementAge ? income.salary : 0)
  const wagesForTax = income.salary

  const crtIncome =
    plan.charitable.crt_enabled && yearIndex < plan.charitable.crt_term_years
      ? plan.charitable.crt_funding * plan.charitable.crt_payout_rate
      : 0

  let gains = gainsFromSale
  if (plan.charitable.daf_appreciated_stock && plan.charitable.daf_annual > 0 && sleeves.taxable > 0) {
    const gift = Math.min(plan.charitable.daf_annual, sleeves.taxable)
    const basisRatio = Math.min(1, sleeves.taxableBasis / Math.max(1, sleeves.taxable))
    sleeves.taxable -= gift
    sleeves.taxableBasis = Math.max(0, sleeves.taxableBasis - gift * basisRatio)
  }

  const afterTax = plan.tax.display_basis !== 'before_tax'
  let withdrawal = 0
  let contribution = 0
  let taxTotal = 0
  let lastTax = taxForYear(plan, age, {
    wages: wagesForTax,
    pension: income.pension,
    socialSecurity: income.social_security,
    otherOrdinary: income.other_income + crtIncome + nuaOrdinary + taxableInterest,
    ira: rmdTaxable,
    conversion,
    qcd,
    gains,
    capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
    charitableCarryforward: carry.charitable,
  }, lookbackMagi)

  const heldRoth = age < 59.5 ? sleeves.rothUnseasoned ?? 0 : 0
  if (heldRoth > 0) {
    sleeves.roth = Math.max(0, sleeves.roth - heldRoth)
  }

  const spendingForPortfolio =
    age >= inputs.retirementAge
      ? spendingNeed
      : extraGoalWithdrawals(plan, age, inputs.longevityAge) +
        liabilityCost(plan, age) +
        insurancePremiums(plan) +
        Math.max(0, plan.charitable.daf_annual) +
        callNeed

  let need = Math.max(0, spendingForPortfolio - portfolioIncome - rmdTaxable - crtIncome)
  const ordinaryRoom = roomInBracket(
    lastTax.ordinaryTaxable,
    filingForPlan(plan, survivorFactor(plan, age) < 1),
    plan.withdrawals.bracket_fill_rate,
  )
  if (!afterTax) {
    const drawn = withdrawFromSleeves(sleeves, need, plan.withdrawals.strategy, ordinaryRoom)
    Object.assign(sleeves, drawn.sleeves)
    gains += drawn.realizedGains
    withdrawal = need - drawn.unmet
    lastTax = taxForYear(plan, age, {
      wages: wagesForTax,
      pension: income.pension,
      socialSecurity: income.social_security,
      otherOrdinary: income.other_income + crtIncome + nuaOrdinary + taxableInterest,
      ira: rmdTaxable + drawn.traditionalTaken,
      conversion,
      qcd,
      gains,
      capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
      charitableCarryforward: carry.charitable,
    }, lookbackMagi)
    taxTotal = lastTax.totalTax
  } else {
    for (let i = 0; i < 5; i += 1) {
      const snapshot = { ...sleeves }
      const drawn = withdrawFromSleeves(
        snapshot,
        need,
        plan.withdrawals.strategy,
        ordinaryRoom,
      )
      const trialGains = gains + drawn.realizedGains
      lastTax = taxForYear(plan, age, {
        wages: wagesForTax,
        pension: income.pension,
        socialSecurity: income.social_security,
        otherOrdinary: income.other_income + crtIncome + nuaOrdinary + taxableInterest,
        ira: rmdTaxable + drawn.traditionalTaken,
        conversion,
        qcd,
        gains: trialGains,
        capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
        charitableCarryforward: carry.charitable,
      }, lookbackMagi)
      const nextNeed = Math.max(
        0,
        spendingForPortfolio + lastTax.totalTax - portfolioIncome - rmdTaxable - crtIncome,
      )
      if (Math.abs(nextNeed - need) < 25) {
        need = nextNeed
        break
      }
      need = nextNeed
    }
    const drawn = withdrawFromSleeves(
      sleeves,
      need,
      plan.withdrawals.strategy,
      ordinaryRoom,
    )
    Object.assign(sleeves, drawn.sleeves)
    gains += drawn.realizedGains
    withdrawal = need - drawn.unmet
    lastTax = taxForYear(plan, age, {
      wages: wagesForTax,
      pension: income.pension,
      socialSecurity: income.social_security,
      otherOrdinary: income.other_income + crtIncome + nuaOrdinary + taxableInterest,
      ira: rmdTaxable + drawn.traditionalTaken,
      conversion,
      qcd,
      gains,
      capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
      charitableCarryforward: carry.charitable,
    }, lookbackMagi)
    taxTotal = lastTax.totalTax
    // A withdrawal can raise the tax bill, and that higher bill can require another
    // withdrawal. One extra pass left a four-figure shortfall on proportional draws
    // even while the portfolio still held millions, and the path was then marked depleted.
    let traditionalWithdrawn = drawn.traditionalTaken
    for (let pass = 0; pass < 8; pass += 1) {
      const shortfall =
        spendingForPortfolio + taxTotal - portfolioIncome - rmdTaxable - crtIncome - withdrawal
      if (shortfall <= 25) break
      const extra = withdrawFromSleeves(
        sleeves,
        shortfall,
        plan.withdrawals.strategy,
        ordinaryRoom,
      )
      Object.assign(sleeves, extra.sleeves)
      gains += extra.realizedGains
      const taken = shortfall - extra.unmet
      withdrawal += taken
      traditionalWithdrawn += extra.traditionalTaken
      if (taken <= 0) break
      lastTax = taxForYear(plan, age, {
        wages: wagesForTax,
        pension: income.pension,
        socialSecurity: income.social_security,
        otherOrdinary: income.other_income + crtIncome + nuaOrdinary + taxableInterest,
        ira: rmdTaxable + traditionalWithdrawn,
        conversion,
        qcd,
        gains,
        capitalLossCarryforward: carry.capitalLoss + harvestedLoss,
        charitableCarryforward: carry.charitable,
      }, lookbackMagi)
      taxTotal = lastTax.totalTax
    }
    const leftover =
      portfolioIncome + rmdTaxable + crtIncome + withdrawal - spendingForPortfolio - taxTotal
    if (leftover > 0) {
      sleeves.cash += leftover
      contribution = leftover
    }
  }

  if (!afterTax) {
    const leftover = portfolioIncome + rmdTaxable + crtIncome - spendingForPortfolio
    if (leftover > 0) {
      sleeves.cash += leftover
      contribution = leftover
    }
  }

  if (heldRoth > 0) sleeves.roth += heldRoth
  sleeves.rothUnseasoned = Math.max(0, (sleeves.rothUnseasoned ?? 0) * 0.8)
  const ending = sleeveTotal(sleeves)
  return {
    withdrawal,
    contribution,
    tax: taxTotal,
    federal: lastTax.federalOrdinary + lastTax.federalLtcg,
    state: lastTax.stateTax,
    niit: lastTax.niit,
    irmaa: lastTax.irmaa,
    rmd,
    qcd,
    conversion,
    gains,
    ending,
    unmet: Math.max(0, spendingForPortfolio + (afterTax ? taxTotal : 0) - portfolioIncome - rmdTaxable - crtIncome - withdrawal),
    magi: lastTax.magi,
    agi: lastTax.agi,
    taxableIncome: lastTax.taxableIncome,
    marginalRate: lastTax.detail.marginalOrdinaryRate,
    effectiveRate: lastTax.detail.effectiveRate,
    bracketHeadroom: lastTax.detail.bracketHeadroom,
    irmaaTier: lastTax.detail.irmaaTier,
    amt: lastTax.detail.amt,
    filing: lastTax.filing,
    capitalLossOut: lastTax.detail.capitalLossCarryforwardOut,
    charitableOut: lastTax.detail.charitableCarryforwardOut,
  }
}

function projectPath(
  inputs: ResolvedInputs,
  nextReturn: (yearIndex: number) => number,
  storeDetails = true,
): PathResult {
  const years = inputs.longevityAge - inputs.currentAge
  const sleeves = sleevesFromPlan(inputs.plan)
  const values = [sleeveTotal(sleeves)]
  const details: YearDetail[] = []
  const magiHistory: number[] = []
  const carry = { capitalLoss: 0, charitable: 0 }
  let depleted = values[0] <= 0
  let depletionAge: number | null = depleted ? inputs.currentAge : null
  let lifetimeTaxes = 0
  let irmaaTotal = 0

  for (let yearIndex = 0; yearIndex < years; yearIndex += 1) {
    const age = inputs.currentAge + yearIndex
    const annualReturn = returnForYear(inputs, yearIndex, nextReturn(yearIndex))
    const detail = depleted
      ? {
          withdrawal: 0,
          contribution: 0,
          tax: 0,
          federal: 0,
          state: 0,
          niit: 0,
          irmaa: 0,
          rmd: 0,
          qcd: 0,
          conversion: 0,
          gains: 0,
          ending: 0,
          unmet: 0,
          magi: 0,
          agi: 0,
          taxableIncome: 0,
          marginalRate: 0,
          effectiveRate: 0,
          bracketHeadroom: 0,
          irmaaTier: 0,
          amt: 0,
          filing: '',
          capitalLossOut: carry.capitalLoss,
          charitableOut: carry.charitable,
        }
      : stepYear(
          inputs,
          sleeves,
          age,
          yearIndex,
          annualReturn,
          yearIndex >= 2 ? magiHistory[yearIndex - 2] ?? null : null,
          carry,
        )
    carry.capitalLoss = detail.capitalLossOut
    carry.charitable = detail.charitableOut
    magiHistory.push(detail.magi)
    if (storeDetails) details.push(detail)
    lifetimeTaxes += detail.tax
    irmaaTotal += detail.irmaa
    values.push(detail.ending)
    // A path is depleted when the portfolio is gone, or when the unpaid amount is
    // larger than what remains. A small tax residual with assets still invested is not depletion.
    if (!depleted && (detail.ending <= 0 || detail.unmet > Math.max(1000, detail.ending))) {
      depleted = true
      depletionAge = age + 1
    }
  }

  return {
    values,
    depleted,
    depletionAge,
    years: details,
    lifetimeTaxes,
    irmaaTotal,
    endingSleeves: { ...sleeves },
  }
}

function buildShockMatrix(years: number, trials: number, seed: number): number[][] {
  const rng = createRng(seed)
  const matrix: number[][] = []
  for (let trial = 0; trial < trials; trial += 1) {
    const path: number[] = []
    for (let year = 0; year < years; year += 1) {
      path.push(drawNormal(rng))
    }
    matrix.push(path)
  }
  return matrix
}

function applyShocks(shocks: number[][], mean: number, volatility: number): number[][] {
  return shocks.map((path) => path.map((shock) => mean + volatility * shock))
}

function buildReturnMatrix(
  years: number,
  trials: number,
  seed: number,
  mean: number,
  volatility: number,
): number[][] {
  return applyShocks(buildShockMatrix(years, trials, seed), mean, volatility)
}

function runTrialsFromMatrix(inputs: ResolvedInputs, matrix: number[][]): PathResult[] {
  return matrix.map((path) => projectPath(inputs, (yearIndex) => path[yearIndex] ?? 0, false))
}

export function runTrialSlice(
  plan: Plan,
  trials: number,
  seed: number,
  start: number,
  count: number,
): Array<{
  values: number[]
  depleted: boolean
  lifetimeTaxes: number
  irmaaTotal: number
  endingSleeves: SleeveBalances
}> {
  const inputs = resolveInputs(plan)
  const years = inputs.longevityAge - inputs.currentAge
  const matrix = buildReturnMatrix(
    years,
    trials,
    seed,
    inputs.assumptions.real_return,
    inputs.assumptions.volatility,
  )
  return matrix.slice(start, start + count).map((path) => {
    const result = projectPath(inputs, (yearIndex) => path[yearIndex] ?? 0, false)
    return {
      values: result.values,
      depleted: result.depleted,
      lifetimeTaxes: result.lifetimeTaxes,
      irmaaTotal: result.irmaaTotal,
      endingSleeves: result.endingSleeves,
    }
  })
}

function runTrials(inputs: ResolvedInputs, trials: number, seed: number): PathResult[] {
  const years = inputs.longevityAge - inputs.currentAge
  const matrix = buildReturnMatrix(
    years,
    trials,
    seed,
    inputs.assumptions.real_return,
    inputs.assumptions.volatility,
  )
  return runTrialsFromMatrix(inputs, matrix)
}

export interface MedianPathMetrics {
  lifetime_taxes: number
  ending_after_tax_wealth: number
  irmaa_total: number
  after_tax_estate_to_heirs: number
}

export function medianPathMetrics(
  plan: Plan,
  trials: Array<{
    values: number[]
    lifetimeTaxes?: number
    irmaaTotal?: number
    endingSleeves?: SleeveBalances
  }>,
): MedianPathMetrics {
  if (trials.length === 0) {
    return {
      lifetime_taxes: 0,
      ending_after_tax_wealth: 0,
      irmaa_total: 0,
      after_tax_estate_to_heirs: 0,
    }
  }
  const ranked = trials
    .map((trial, index) => ({ trial, index, ending: trial.values.at(-1) ?? 0 }))
    .sort((a, b) => a.ending - b.ending || a.index - b.index)
  const chosen = ranked[Math.round((ranked.length - 1) * 0.5)]?.trial ?? trials[0]
  const ending = chosen.values.at(-1) ?? 0
  const estate = chosen.endingSleeves
    ? afterTaxEstateValue(plan, chosen.endingSleeves, ending)
    : null
  return {
    lifetime_taxes: chosen.lifetimeTaxes ?? 0,
    ending_after_tax_wealth: ending,
    irmaa_total: chosen.irmaaTotal ?? 0,
    after_tax_estate_to_heirs: estate?.heirsNet ?? 0,
  }
}

function successRateOf(trials: PathResult[]): number {
  if (trials.length === 0) return 0
  return (
    trials.filter((trial) => !trial.depleted && (trial.values.at(-1) ?? 0) > 0).length /
    trials.length
  )
}

function summarizeBands(inputs: ResolvedInputs, trials: PathResult[]): ConfidenceBandPoint[] {
  const years = inputs.longevityAge - inputs.currentAge
  const bands: ConfidenceBandPoint[] = []
  for (let yearIndex = 0; yearIndex <= years; yearIndex += 1) {
    const column = sortedCopy(trials.map((trial) => trial.values[yearIndex] ?? 0))
    bands.push({
      year: yearIndex,
      age: inputs.currentAge + yearIndex,
      p10: percentile(column, 0.1),
      p25: percentile(column, 0.25),
      p50: percentile(column, 0.5),
      p75: percentile(column, 0.75),
      p90: percentile(column, 0.9),
    })
  }
  return bands
}

function trajectoryFromPath(inputs: ResolvedInputs, path: PathResult): TrajectoryPoint[] {
  return path.values.map((portfolio_value, year) => ({
    year,
    age: inputs.currentAge + year,
    portfolio_value,
  }))
}

function formatMoney(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000
    const digits = millions >= 10 ? 1 : 2
    return `${sign}$${millions.toFixed(digits)}M`
  }
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1000)}k`
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function fundedPhrase(successRate: number): string {
  return `${Math.round(successRate * 100)}% of paths`
}

function withPatchedPlan(plan: Plan, patch: (draft: Plan) => void): Plan {
  const draft = clonePlan(plan)
  patch(draft)
  return draft
}

function setRetirementSpending(plan: Plan, amount: number): void {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) goal.annual_amount = amount
  plan.spending.retirement_baseline = amount
}

function fundedShareForPlan(plan: Plan, matrix: number[][]): number {
  return successRateOf(runTrialsFromMatrix(resolveInputs(plan), matrix))
}

export function monteCarloSupportedSpending(
  plan: Plan,
  options: SimulationOptions = {},
): SupportedSpendingResult {
  const trials = options.trials ?? Math.min(SEARCH_TRIALS, 250)
  const seed = options.seed ?? DEFAULT_SEED
  const inputs = resolveInputs(plan)
  const years = inputs.longevityAge - inputs.currentAge
  const matrix = buildReturnMatrix(
    years,
    trials,
    seed,
    inputs.assumptions.real_return,
    inputs.assumptions.volatility,
  )

  const spendingPlan = clonePlan(inputs.plan)
  const shareAt = (amount: number) => {
    setRetirementSpending(spendingPlan, amount)
    return successRateOf(runTrialsFromMatrix(resolveInputs(spendingPlan), matrix))
  }

  if (shareAt(0) < TARGET_FUNDED_SHARE) {
    return {
      amount: 0,
      above_bound: false,
      bound: SUPPORTED_SPENDING_BOUND,
      target_funded_share: TARGET_FUNDED_SHARE,
      funded_share_at_amount: shareAt(0),
    }
  }

  let low = 0
  let high = Math.max(
    80_000,
    inputs.retirementSpending * 2,
    inputs.startingPortfolio * 0.06,
    120_000,
  )
  while (shareAt(high) >= TARGET_FUNDED_SHARE && high < SUPPORTED_SPENDING_BOUND) {
    high = Math.min(SUPPORTED_SPENDING_BOUND, high * 2)
  }

  if (shareAt(high) >= TARGET_FUNDED_SHARE) {
    return {
      amount: high,
      above_bound: true,
      bound: high,
      target_funded_share: TARGET_FUNDED_SHARE,
      funded_share_at_amount: shareAt(high),
    }
  }

  for (let i = 0; i < 8; i += 1) {
    const mid = (low + high) / 2
    if (shareAt(mid) >= TARGET_FUNDED_SHARE) low = mid
    else high = mid
  }

  const amount = Math.round(low / 1000) * 1000
  const confirmTrials = Math.max(trials, 200)
  const confirmMatrix = buildReturnMatrix(
    years,
    confirmTrials,
    seed,
    inputs.assumptions.real_return,
    inputs.assumptions.volatility,
  )
  const confirmShare = (candidate: number) => {
    setRetirementSpending(spendingPlan, candidate)
    return successRateOf(runTrialsFromMatrix(resolveInputs(spendingPlan), confirmMatrix))
  }
  let confirmed = amount
  if (confirmShare(confirmed) < TARGET_FUNDED_SHARE) {
    confirmed = Math.max(0, confirmed - 10000)
  }
  return {
    amount: confirmed,
    above_bound: false,
    bound: SUPPORTED_SPENDING_BOUND,
    target_funded_share: TARGET_FUNDED_SHARE,
    funded_share_at_amount: confirmShare(confirmed),
  }
}

function extractKeyDrivers(plan: Plan, inputs: ResolvedInputs, seed: number): KeyDriver[] {
  const years = inputs.longevityAge - inputs.currentAge
  const probes: Array<{
    id: string
    label: string
    value: string
    explanation: string
    delta: number
  }> = []

  const shocks = buildShockMatrix(years, DRIVER_TRIALS, seed)
  const shareDelta = (up: Plan, down: Plan) => {
    const upYears = Math.max(1, householdHorizonAge(up) - Math.round(primaryMember(up).current_age))
    const downYears = Math.max(1, householdHorizonAge(down) - Math.round(primaryMember(down).current_age))
    const upShocks = upYears === years ? shocks : buildShockMatrix(upYears, DRIVER_TRIALS, seed)
    const downShocks = downYears === years ? shocks : buildShockMatrix(downYears, DRIVER_TRIALS, seed)
    const upShare = fundedShareForPlan(
      up,
      applyShocks(upShocks, up.assumptions.real_return, up.assumptions.volatility),
    )
    const downShare = fundedShareForPlan(
      down,
      applyShocks(downShocks, down.assumptions.real_return, down.assumptions.volatility),
    )
    return Math.abs(upShare - downShare)
  }

  const returnUp = withPatchedPlan(plan, (draft) => {
    draft.assumptions.real_return += 0.005
  })
  const returnDown = withPatchedPlan(plan, (draft) => {
    draft.assumptions.real_return -= 0.005
  })
  probes.push({
    id: 'real_return',
    label: 'Expected real return',
    value: formatPercent(inputs.assumptions.real_return),
    explanation:
      'A half-point move in the illustrative real return changes how often the goals stay funded.',
    delta: shareDelta(returnUp, returnDown),
  })

  const volUp = withPatchedPlan(plan, (draft) => {
    draft.assumptions.volatility += 0.02
  })
  const volDown = withPatchedPlan(plan, (draft) => {
    draft.assumptions.volatility = Math.max(0.01, draft.assumptions.volatility - 0.02)
  })
  probes.push({
    id: 'volatility',
    label: 'Volatility',
    value: formatPercent(inputs.assumptions.volatility),
    explanation:
      'Wider year-to-year swings change the share of paths that stay funded through the horizon.',
    delta: shareDelta(volUp, volDown),
  })

  const inflationUp = withPatchedPlan(plan, (draft) => {
    draft.assumptions.inflation += 0.005
  })
  const inflationDown = withPatchedPlan(plan, (draft) => {
    draft.assumptions.inflation = Math.max(0, draft.assumptions.inflation - 0.005)
  })
  probes.push({
    id: 'inflation',
    label: 'Inflation',
    value: formatPercent(inputs.assumptions.inflation),
    explanation:
      'Savings stay at the entered dollar amount, so higher inflation reduces their real value.',
    delta: shareDelta(inflationUp, inflationDown),
  })

  const longevityUp = withPatchedPlan(plan, (draft) => {
    draft.assumptions.longevity_default += 2
    for (const member of draft.household.members) {
      if (member.longevity_age != null) member.longevity_age += 2
    }
  })
  const longevityDown = withPatchedPlan(plan, (draft) => {
    const next = Math.max(inputs.currentAge + 1, draft.assumptions.longevity_default - 2)
    draft.assumptions.longevity_default = next
    for (const member of draft.household.members) {
      if (member.longevity_age != null) {
        member.longevity_age = Math.max(member.current_age + 1, member.longevity_age - 2)
      }
    }
  })
  probes.push({
    id: 'longevity',
    label: 'Longevity',
    value: `Age ${inputs.longevityAge}`,
    explanation: 'A longer horizon adds years of withdrawals the portfolio has to cover.',
    delta: shareDelta(longevityUp, longevityDown),
  })

  const spendingUp = withPatchedPlan(plan, (draft) => {
    setRetirementSpending(draft, inputs.retirementSpending * 1.05)
  })
  const spendingDown = withPatchedPlan(plan, (draft) => {
    setRetirementSpending(draft, inputs.retirementSpending * 0.95)
  })
  probes.push({
    id: 'spending',
    label: 'Retirement spending',
    value: `${formatMoney(inputs.retirementSpending)} / year`,
    explanation:
      'The annual spending goal is withdrawn in today\'s dollars from retirement through the horizon.',
    delta: shareDelta(spendingUp, spendingDown),
  })

  const ranked = probes.slice().sort((a, b) => b.delta - a.delta)
  const topDelta = ranked[0]?.delta ?? 0

  return ranked.map((probe) => {
    const ratio = topDelta <= 0 ? 0 : probe.delta / topDelta
    const impact = ratio >= 0.66 ? 'high' : ratio >= 0.33 ? 'medium' : 'low'
    const move =
      probe.delta < 0.01
        ? 'This input currently moves the funded share only slightly.'
        : `A modest change in this input moves the funded share by about ${Math.round(probe.delta * 100)} percentage points.`
    return {
      id: probe.id,
      label: probe.label,
      value: probe.value,
      impact,
      explanation: `${probe.explanation} ${move}`,
    }
  })
}

function buildCashFlow(inputs: ResolvedInputs, path: PathResult): CashFlowYear[] {
  const context = cashContext(inputs)
  const rows: CashFlowYear[] = []
  const years = inputs.longevityAge - inputs.currentAge
  for (let yearIndex = 0; yearIndex < years; yearIndex += 1) {
    const age = inputs.currentAge + yearIndex
    const income = incomeBreakdown(
      inputs.plan,
      age,
      yearIndex,
      context.inflation,
    )
    const detail = path.years[yearIndex]
    const partner = partnerMember(inputs.plan)
    rows.push({
      year: yearIndex,
      age,
      partner_age: partner
        ? partner.current_age + (age - inputs.currentAge)
        : undefined,
      salary: income.salary,
      social_security: income.social_security,
      pension: income.pension,
      other_income: income.other_income,
      total_income: income.total,
      living_spending: livingSpending(inputs.plan, age, inputs.retirementAge),
      goal_outflows: extraGoalWithdrawals(inputs.plan, age, inputs.longevityAge),
      savings:
        age < inputs.savingsUntilAge
          ? inputs.annualSavings / (1 + inputs.assumptions.inflation) ** yearIndex
          : 0,
      portfolio_withdrawal: detail?.withdrawal ?? 0,
      portfolio_contribution: detail?.contribution ?? 0,
      ending_balance: path.values[yearIndex + 1] ?? 0,
      survivor: survivorFactor(inputs.plan, age) < 1,
      federal_tax: detail?.federal ?? 0,
      state_tax: detail?.state ?? 0,
      niit: detail?.niit ?? 0,
      irmaa: detail?.irmaa ?? 0,
      total_tax: detail?.tax ?? 0,
      rmd: detail?.rmd ?? 0,
      qcd: detail?.qcd ?? 0,
      roth_conversion: detail?.conversion ?? 0,
      realized_gains: detail?.gains ?? 0,
      agi: detail?.agi ?? 0,
      taxable_income: detail?.taxableIncome ?? 0,
      marginal_rate: detail?.marginalRate ?? 0,
      effective_rate: detail?.effectiveRate ?? 0,
      bracket_headroom: detail?.bracketHeadroom ?? 0,
      irmaa_tier: detail?.irmaaTier ?? 0,
      amt: detail?.amt ?? 0,
      filing_status: detail?.filing ?? '',
    })
  }
  const last = rows.at(-1)
  if (last) {
    rows.push({
      ...last,
      year: last.year + 1,
      age: inputs.longevityAge,
      salary: 0,
      social_security: 0,
      pension: 0,
      other_income: 0,
      total_income: 0,
      living_spending: 0,
      goal_outflows: 0,
      savings: 0,
      portfolio_withdrawal: 0,
      portfolio_contribution: 0,
      ending_balance: path.values.at(-1) ?? last.ending_balance,
      federal_tax: 0,
      state_tax: 0,
      niit: 0,
      irmaa: 0,
      total_tax: 0,
      rmd: 0,
      qcd: 0,
      roth_conversion: 0,
      realized_gains: 0,
    })
  }
  return rows
}

function afterTaxEstateValue(plan: Plan, sleeves: SleeveBalances, netWorthNow: number): EstateBreakdown {
  const years = Math.max(0, householdHorizonAge(plan) - primaryMember(plan).current_age)
  const sheet = netWorthSummary(plan)
  const growth = (1 + plan.assumptions.real_return) ** Math.min(years, 20)
  const realEstate = (plan.real_estate ?? []).reduce((sum, item) => {
    if (!item.in_estate) return sum
    return sum + item.market_value * (1 + item.appreciation_rate) ** years
  }, 0)
  const business = (plan.businesses ?? []).reduce(
    (sum, item) => sum + (item.in_estate ? item.market_value : 0),
    0,
  )
  const insuranceInside = (plan.insurance ?? []).reduce((sum, policy) => {
    if (policy.owner === 'ilit') return sum
    return sum + policy.death_benefit
  }, 0)
  const outside = (plan.insurance ?? []).reduce((sum, policy) => {
    if (policy.owner === 'ilit') return sum + policy.death_benefit
    return sum
  }, 0)
  const debts = (plan.liabilities ?? []).reduce((sum, item) => sum + Math.max(0, item.balance), 0)
  const investable = sleeveTotal(sleeves)
  const grossEstate = investable + realEstate + business + insuranceInside
  const annualGifts =
    Math.max(0, plan.estate.annual_exclusion_gifts) * Math.max(0, years)
  const charity =
    Math.max(0, grossEstate - debts) * Math.max(0, plan.estate.charity_percent)
  const taxableEstate = Math.max(0, grossEstate - debts - charity - annualGifts)
  const married = Boolean(partnerMember(plan))
  const tax = computeEstateTax({
    taxableEstate,
    settings: plan.estate,
    married,
    yearsFromNow: years,
    inflation: plan.assumptions.inflation,
    dollarBasis: 'today',
  })
  const ira = sleeves.traditional
  const inheritedIraTax = ira * Math.max(0, plan.estate.heir_ordinary_rate)
  const heirsPretax = Math.max(0, taxableEstate - tax.federalTax - tax.stateTax)
  const heirsNet = Math.max(0, heirsPretax - inheritedIraTax)
  void netWorthNow
  void growth
  void sheet
  return {
    grossEstate,
    outsideEstate: outside,
    debts,
    charity,
    taxableEstate,
    federalExemption: tax.federalExemption,
    federalTax: tax.federalTax,
    stateExemptionUsed: tax.stateExemptionUsed,
    stateTax: tax.stateTax,
    nyCliffApplied: tax.nyCliffApplied,
    heirsPretax,
    inheritedIraTax,
    heirsNet,
    totalTax: tax.federalTax + tax.stateTax + inheritedIraTax,
  }
}

function comparisonRow(
  id: string,
  name: string,
  result: ResultSummary,
  current: boolean,
): StrategyComparisonRow {
  return {
    id,
    name: current ? `Current plan · ${name}` : name,
    lifetime_taxes: result.median_lifetime_taxes,
    ending_after_tax_wealth: result.median_path_ending,
    funded_share: result.success_rate,
    irmaa_total: result.median_irmaa,
    after_tax_estate_to_heirs: result.median_heirs,
  }
}

function compareStrategies(plan: Plan, seed: number, trials: number): {
  withdrawal: StrategyComparisonRow[]
  roth: StrategyComparisonRow[]
} {
  const strategies: Array<{ id: WithdrawalStrategy; name: string }> = [
    { id: 'conventional', name: 'Taxable, then deferred, then Roth' },
    { id: 'proportional', name: 'Proportional across accounts' },
    { id: 'bracket_fill', name: 'Fill the chosen tax bracket' },
  ]
  const withdrawal = strategies
    .map((item) => {
      const draft = clonePlan(plan)
      draft.withdrawals.strategy = item.id
      const result = simulatePlan(draft, {
        trials,
        seed,
        includeDrivers: false,
        includeSupportedSpending: false,
        includeCashFlow: false,
        includeComparisons: false,
      })
      return comparisonRow(item.id, item.name, result, item.id === plan.withdrawals.strategy)
    })
    .sort((a, b) => Number(b.name.startsWith('Current plan')) - Number(a.name.startsWith('Current plan')))

  const without = clonePlan(plan)
  without.roth_conversion.enabled = false
  const withRoth = clonePlan(plan)
  withRoth.roth_conversion.enabled = true
  const options = {
    trials,
    seed,
    includeDrivers: false,
    includeSupportedSpending: false,
    includeCashFlow: false,
    includeComparisons: false,
  } as const
  const base = simulatePlan(without, options)
  const converted = simulatePlan(withRoth, options)
  const roth: StrategyComparisonRow[] = [
    comparisonRow('no-roth', 'No Roth conversions', base, !plan.roth_conversion.enabled),
    comparisonRow('roth', 'Convert up to the chosen bracket', converted, plan.roth_conversion.enabled),
  ].sort((a, b) => Number(b.name.startsWith('Current plan')) - Number(a.name.startsWith('Current plan')))
  return { withdrawal, roth }
}

function concentratedComparison(plan: Plan): { hold: number; diversify: number } {
  if ((plan.concentrated_positions ?? []).length === 0) {
    return { hold: 0, diversify: 0 }
  }
  const holdPlan = clonePlan(plan)
  holdPlan.concentrated_positions = holdPlan.concentrated_positions.map((item) => ({
    ...item,
    diversify_years: 0,
  }))
  const diversifyPlan = clonePlan(plan)
  const hold = projectPath(resolveInputs(holdPlan), () => holdPlan.assumptions.real_return)
  const diversify = projectPath(
    resolveInputs(diversifyPlan),
    () => diversifyPlan.assumptions.real_return,
  )
  return {
    hold: hold.values.at(-1) ?? 0,
    diversify: diversify.values.at(-1) ?? 0,
  }
}

function buildOutcomeCopy(
  inputs: ResolvedInputs,
  successRate: number,
  supported: SupportedSpendingResult,
): { primary_outcome: string; success_range: string } {
  const spendingLabel = supported.above_bound
    ? `more than ${formatMoney(supported.bound)}`
    : formatMoney(supported.amount)
  const basis =
    inputs.plan.tax.display_basis === 'before_tax' ? 'before tax' : 'after tax'
  return {
    primary_outcome: `Funded through age ${inputs.longevityAge} in ${fundedPhrase(successRate)}.`,
    success_range: supported.above_bound
      ? `Supported spending is ${spendingLabel} a year, compared with the ${formatMoney(inputs.retirementSpending)} goal. Figures are ${basis} and in today's dollars.`
      : `Supported spending is about ${spendingLabel} a year, compared with the ${formatMoney(inputs.retirementSpending)} goal. Figures are ${basis} and in today's dollars.`,
  }
}

export function simulatePlan(plan: Plan, options: SimulationOptions = {}): ResultSummary {
  const trials = options.trials ?? DEFAULT_TRIALS
  const seed = options.seed ?? DEFAULT_SEED
  const includeDrivers = options.includeDrivers ?? true
  const includeSupportedSpending = options.includeSupportedSpending ?? true
  const includeCashFlow = options.includeCashFlow ?? true
  const includeComparisons = options.includeComparisons ?? includeCashFlow
  const inputs = resolveInputs(plan)
  const deterministic = projectPath(inputs, () => inputs.assumptions.real_return)
  const trialResults = runTrials(inputs, trials, seed)
  const bands = summarizeBands(inputs, trialResults)
  const endings = trialResults.map((trial) => trial.values[trial.values.length - 1] ?? 0)
  const sortedEndings = sortedCopy(endings)
  const successRate = successRateOf(trialResults)
  const meanEnding =
    endings.reduce((sum, value) => sum + value, 0) / Math.max(1, endings.length)
  const supported = includeSupportedSpending
    ? monteCarloSupportedSpending(inputs.plan, { trials: 80, seed })
    : {
        amount: 0,
        above_bound: false,
        bound: SUPPORTED_SPENDING_BOUND,
        target_funded_share: TARGET_FUNDED_SHARE,
        funded_share_at_amount: 0,
      }
  const copy = buildOutcomeCopy(inputs, successRate, supported)
  const lastBand = bands[bands.length - 1]
  const cashFlow = includeCashFlow ? buildCashFlow(inputs, deterministic) : []
  const estate = afterTaxEstateValue(
    inputs.plan,
    deterministic.endingSleeves,
    deterministic.values.at(-1) ?? 0,
  )
  const median = medianPathMetrics(inputs.plan, trialResults)
  const built = includeComparisons
    ? buildPlanComparisons(inputs.plan, seed, trials, successRate)
    : { withdrawal: [], roth: [], planning: [] }
  const comparisons = { withdrawal: built.withdrawal, roth: built.roth }
  const concentrated = concentratedComparison(inputs.plan)

  return {
    primary_outcome: copy.primary_outcome,
    success_range: copy.success_range,
    trajectory: trajectoryFromPath(inputs, deterministic),
    confidence_band: bands,
    key_drivers: includeDrivers ? extractKeyDrivers(inputs.plan, inputs, seed) : [],
    behavioral_delta: null,
    assumption_snapshot: cloneAssumptions(inputs.plan.assumptions),
    cash_flow: includeCashFlow ? cashFlow : [],
    median_ending_value: percentile(sortedEndings, 0.5),
    mean_ending_value: meanEnding,
    deterministic_ending_value: deterministic.values.at(-1) ?? 0,
    ending_range_low: lastBand?.p25 ?? 0,
    ending_range_high: lastBand?.p75 ?? 0,
    success_rate: successRate,
    trials,
    seed,
    display_dollars: 'today',
    planning_horizon_age: inputs.longevityAge,
    retirement_age: inputs.retirementAge,
    goal_annual_spending: inputs.retirementSpending,
    supported_annual_spending: supported.amount,
    supported_spending_above_bound: supported.above_bound,
    supported_spending_bound: supported.bound,
    tax_basis: inputs.plan.tax.display_basis,
    net_worth: netWorthSummary(inputs.plan),
    estate,
    lifetime_taxes: deterministic.lifetimeTaxes,
    median_lifetime_taxes: median.lifetime_taxes,
    median_path_ending: median.ending_after_tax_wealth,
    median_irmaa: median.irmaa_total,
    median_heirs: median.after_tax_estate_to_heirs,
    mean_lifetime_taxes:
      trialResults.reduce((sum, trial) => sum + trial.lifetimeTaxes, 0) / Math.max(1, trialResults.length),
    withdrawal_strategy: inputs.plan.withdrawals.strategy,
    withdrawal_comparison: comparisons.withdrawal,
    roth_comparison: comparisons.roth,
    concentrated_hold_ending: concentrated.hold,
    concentrated_diversify_ending: concentrated.diversify,
    engine_version: '2.0.0',
    tax_table_version: '2026.1',
    planning_comparison: built.planning,
    roth_five_year_warning: rothFiveYearWarning(inputs.plan, deterministic),
  }
}

export function buildPlanComparisons(
  plan: Plan,
  seed: number,
  trials: number,
  successRate: number,
): {
  withdrawal: StrategyComparisonRow[]
  roth: StrategyComparisonRow[]
  planning: StrategyComparisonRow[]
} {
  const comparisons = compareStrategies(plan, seed, trials)
  for (const row of comparisons.withdrawal) {
    if (row.id === plan.withdrawals.strategy) row.funded_share = successRate
  }
  if (plan.roth_conversion.enabled) {
    const rothRow = comparisons.roth.find((row) => row.id === 'roth')
    if (rothRow) rothRow.funded_share = successRate
  } else {
    const baseRow = comparisons.roth.find((row) => row.id === 'no-roth')
    if (baseRow) baseRow.funded_share = successRate
  }
  const planning = planningComparison(plan, trials, seed)
  const planningBase = planning.find((row) => row.id === 'planning-base')
  if (planningBase) planningBase.funded_share = successRate
  return { withdrawal: comparisons.withdrawal, roth: comparisons.roth, planning }
}

function planningComparison(plan: Plan, trials: number, seed: number): StrategyComparisonRow[] {
  const rows: Array<{ id: string; name: string; patch: (draft: Plan) => void }> = [
    {
      id: 'tlh',
      name: 'Harvest losses in down years',
      patch: (draft) => {
        draft.tax.tax_loss_harvest = true
      },
    },
    {
      id: 'location',
      name: 'Place bonds in tax-deferred accounts',
      patch: (draft) => {
        draft.tax.asset_location = true
      },
    },
    {
      id: 'nua',
      name: 'Use net unrealized appreciation on employer stock',
      patch: (draft) => {
        draft.tax.nua_election = true
      },
    },
  ]
  const base = simulatePlan(plan, {
    trials,
    seed,
    includeDrivers: false,
    includeSupportedSpending: false,
    includeComparisons: false,
    includeCashFlow: true,
  })
  const mapped = rows.map((row) => {
    const draft = clonePlan(plan)
    row.patch(draft)
    const result = simulatePlan(draft, {
      trials,
      seed,
      includeDrivers: false,
      includeSupportedSpending: false,
      includeComparisons: false,
      includeCashFlow: false,
    })
    return comparisonRow(row.id, row.name, result, false)
  })
  return [comparisonRow('planning-base', 'No planning action added', base, true), ...mapped]
}

function rothFiveYearWarning(plan: Plan, path: PathResult): string | null {
  const early = path.years.find((year, index) => {
    const age = Math.round(primaryMember(plan).current_age) + index
    return age < 59.5 && year.conversion > 0
  })
  if (!early && !plan.roth_conversion.enabled) return null
  if (Math.round(primaryMember(plan).current_age) >= 59.5) return null
  return 'A Roth conversion starts a five-year clock. Withdrawals of converted amounts before age 59½, or before that clock ends, can be taxed and penalized, so the plan leaves those dollars in the Roth account.'
}

export function deterministicEndingValue(plan: Plan): number {
  const inputs = resolveInputs(plan)
  return projectPath(inputs, () => inputs.assumptions.real_return).values.at(-1) ?? 0
}

export function simulateScenario(
  plan: Plan,
  scenario: Scenario,
  options: SimulationOptions = {},
): ResultSummary {
  const applied = applyScenario(plan, scenario)
  const result = simulatePlan(applied, { ...options, includeComparisons: false })
  if (scenario.type !== 'behavioral') return result

  const base = simulatePlan(plan, { ...options, includeComparisons: false })
  return {
    ...result,
    behavioral_delta: buildBehavioralDelta(scenario, base, result),
  }
}
