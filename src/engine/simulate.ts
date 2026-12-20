import {
  TARGET_FUNDED_SHARE,
  householdHorizonAge,
  householdSavingsEndAge,
  primaryMember,
  retirementSpending,
  SUPPORTED_SPENDING_BOUND,
} from '../data/defaults'
import type { Assumptions, Plan, Scenario } from '../types/plan'
import type {
  CashFlowYear,
  ConfidenceBandPoint,
  KeyDriver,
  ResultSummary,
  SupportedSpendingResult,
  TrajectoryPoint,
} from '../types/result'
import {
  annualCashFlow,
  cashFlowForYear,
  type CashFlowContext,
} from './cashflow'
import { percentile, sortedCopy } from './percentiles'
import { createRng, drawNormal } from './rng'
import { applyScenario, buildBehavioralDelta, clonePlan } from './scenarios'
import { sumBuckets, withdrawFromPortfolio } from './withdrawals'

export const DEFAULT_TRIALS = 1000
export const DEFAULT_SEED = 20261220
const DRIVER_TRIALS = 240
const SEARCH_TRIALS = 1000

export interface SimulationOptions {
  trials?: number
  seed?: number
  includeDrivers?: boolean
  includeSupportedSpending?: boolean
  includeCashFlow?: boolean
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

interface PathResult {
  values: number[]
  depleted: boolean
  depletionAge: number | null
}

const DOWNTURN_RETURNS = [-0.15, -0.08, 0.02]

function cloneAssumptions(assumptions: Assumptions): Assumptions {
  return { ...assumptions }
}

export function resolveInputs(plan: Plan): ResolvedInputs {
  const member = primaryMember(plan)
  const currentAge = Math.round(member.current_age)
  const retirementAge = Math.round(member.retirement_age ?? 65)
  const longevityAge = householdHorizonAge(plan)

  return {
    plan,
    currentAge,
    retirementAge: Math.max(retirementAge, currentAge),
    savingsUntilAge: Math.max(householdSavingsEndAge(plan), currentAge),
    longevityAge: Math.max(longevityAge, currentAge + 1),
    startingPortfolio: Math.max(0, sumBuckets(plan.asset_buckets)),
    annualSavings: Math.max(0, plan.annual_savings),
    retirementSpending: Math.max(0, retirementSpending(plan)),
    assumptions: cloneAssumptions(plan.assumptions),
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

function realCashFlow(inputs: ResolvedInputs, age: number, yearIndex: number): number {
  return annualCashFlow(cashContext(inputs), age, yearIndex)
}

function stepPortfolio(
  inputs: ResolvedInputs,
  portfolio: number,
  annualReturn: number,
  cashFlow: number,
): number {
  const grown = portfolio * Math.max(0, 1 + annualReturn)
  if (cashFlow >= 0) return grown + cashFlow
  return withdrawFromPortfolio(grown, -cashFlow, inputs.plan.asset_buckets)
}

function stressStartYearIndex(inputs: ResolvedInputs): number {
  if (!inputs.assumptions.sequence_stress_enabled) return Number.POSITIVE_INFINITY
  if (inputs.assumptions.sequence_stress_start === 'plan_start') return 0
  return Math.max(0, inputs.retirementAge - inputs.currentAge)
}

function applyDrawdownIfNeeded(
  inputs: ResolvedInputs,
  portfolio: number,
  yearIndex: number,
): number {
  if (inputs.assumptions.behavioral_case !== 'cash_after_drop') return portfolio
  if (yearIndex !== stressStartYearIndex(inputs)) return portfolio
  const drawdown = inputs.assumptions.sequence_stress_drawdown ?? 0
  return Math.max(0, portfolio * (1 - drawdown))
}

function returnForYear(
  inputs: ResolvedInputs,
  yearIndex: number,
  marketReturn: number,
): number {
  if (!inputs.assumptions.sequence_stress_enabled) return marketReturn
  const start = stressStartYearIndex(inputs)

  if (inputs.assumptions.behavioral_case === 'retirement_downturn') {
    const offset = yearIndex - start
    if (offset >= 0 && offset < DOWNTURN_RETURNS.length) {
      return DOWNTURN_RETURNS[offset]
    }
    return marketReturn
  }

  const stressYears = inputs.assumptions.sequence_stress_years ?? 0
  if (yearIndex >= start && yearIndex < start + stressYears) {
    return inputs.assumptions.sequence_stress_return ?? 0
  }
  return marketReturn
}

function projectPath(
  inputs: ResolvedInputs,
  nextReturn: (yearIndex: number) => number,
): PathResult {
  const years = inputs.longevityAge - inputs.currentAge
  const values = [inputs.startingPortfolio]
  let portfolio = inputs.startingPortfolio
  let depleted = portfolio <= 0
  let depletionAge: number | null = depleted ? inputs.currentAge : null

  for (let yearIndex = 0; yearIndex < years; yearIndex += 1) {
    const age = inputs.currentAge + yearIndex
    portfolio = depleted ? 0 : applyDrawdownIfNeeded(inputs, portfolio, yearIndex)
    if (!depleted && portfolio <= 0) {
      depleted = true
      depletionAge = age
    }
    const cashFlow = depleted ? 0 : realCashFlow(inputs, age, yearIndex)
    const annualReturn = returnForYear(inputs, yearIndex, nextReturn(yearIndex))
    portfolio = depleted ? 0 : stepPortfolio(inputs, portfolio, annualReturn, cashFlow)
    values.push(portfolio)
    if (!depleted && portfolio <= 0) {
      depleted = true
      depletionAge = age + 1
    }
  }

  return { values, depleted, depletionAge }
}

function buildReturnMatrix(
  years: number,
  trials: number,
  seed: number,
  mean: number,
  volatility: number,
): number[][] {
  const rng = createRng(seed)
  const matrix: number[][] = []
  for (let trial = 0; trial < trials; trial += 1) {
    const path: number[] = []
    for (let year = 0; year < years; year += 1) {
      path.push(mean + volatility * drawNormal(rng))
    }
    matrix.push(path)
  }
  return matrix
}

function runTrialsFromMatrix(
  inputs: ResolvedInputs,
  matrix: number[][],
): PathResult[] {
  return matrix.map((path) => projectPath(inputs, (yearIndex) => path[yearIndex] ?? 0))
}

function runTrials(
  inputs: ResolvedInputs,
  trials: number,
  seed: number,
): PathResult[] {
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

function successRateOf(trials: PathResult[]): number {
  if (trials.length === 0) return 0
  return (
    trials.filter((trial) => !trial.depleted && (trial.values.at(-1) ?? 0) > 0).length /
    trials.length
  )
}

function summarizeBands(
  inputs: ResolvedInputs,
  trials: PathResult[],
): ConfidenceBandPoint[] {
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

function trajectoryFromPath(
  inputs: ResolvedInputs,
  path: PathResult,
): TrajectoryPoint[] {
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

function fundedShareForPlan(
  plan: Plan,
  matrix: number[][],
): number {
  return successRateOf(runTrialsFromMatrix(resolveInputs(plan), matrix))
}

export function monteCarloSupportedSpending(
  plan: Plan,
  options: SimulationOptions = {},
): SupportedSpendingResult {
  const trials = options.trials ?? SEARCH_TRIALS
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

  const spendingPlan = clonePlan(plan)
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
  let high = Math.max(80_000, inputs.retirementSpending * 2, 120_000)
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

  for (let i = 0; i < 18; i += 1) {
    const mid = (low + high) / 2
    if (shareAt(mid) >= TARGET_FUNDED_SHARE) low = mid
    else high = mid
  }

  const amount = Math.round(low / 1000) * 1000
  return {
    amount,
    above_bound: false,
    bound: SUPPORTED_SPENDING_BOUND,
    target_funded_share: TARGET_FUNDED_SHARE,
    funded_share_at_amount: shareAt(amount),
  }
}

function extractKeyDrivers(
  plan: Plan,
  inputs: ResolvedInputs,
  seed: number,
): KeyDriver[] {
  const years = inputs.longevityAge - inputs.currentAge
  const probes: Array<{
    id: string
    label: string
    value: string
    explanation: string
    delta: number
  }> = []

  const shareDelta = (up: Plan, down: Plan) => {
    const matrixUp = buildReturnMatrix(
      years,
      DRIVER_TRIALS,
      seed,
      up.assumptions.real_return,
      up.assumptions.volatility,
    )
    // Use a shared seed; return and volatility probes change the matrix, others reuse base draws.
    const upShare = fundedShareForPlan(up, matrixUp)
    const matrixDown = buildReturnMatrix(
      years,
      DRIVER_TRIALS,
      seed,
      down.assumptions.real_return,
      down.assumptions.volatility,
    )
    const downShare = fundedShareForPlan(down, matrixDown)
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
    rows.push(
      cashFlowForYear(
        inputs.plan,
        age,
        yearIndex,
        path.values[yearIndex + 1] ?? 0,
        context,
      ),
    )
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
    })
  }
  return rows
}

function buildOutcomeCopy(
  inputs: ResolvedInputs,
  successRate: number,
  supported: SupportedSpendingResult,
): { primary_outcome: string; success_range: string } {
  const spendingLabel = supported.above_bound
    ? `above ${formatMoney(supported.bound)}`
    : formatMoney(supported.amount)
  return {
    primary_outcome: `Funded through age ${inputs.longevityAge} in ${fundedPhrase(successRate)}.`,
    success_range: `Monte Carlo supported spending is about ${spendingLabel} a year, compared with the ${formatMoney(inputs.retirementSpending)} goal. Figures are before tax and in today's dollars.`,
  }
}

export function simulatePlan(
  plan: Plan,
  options: SimulationOptions = {},
): ResultSummary {
  const trials = options.trials ?? DEFAULT_TRIALS
  const seed = options.seed ?? DEFAULT_SEED
  const includeDrivers = options.includeDrivers ?? true
  const includeSupportedSpending = options.includeSupportedSpending ?? true
  const includeCashFlow = options.includeCashFlow ?? true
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
    ? monteCarloSupportedSpending(plan, { trials, seed })
    : {
        amount: 0,
        above_bound: false,
        bound: SUPPORTED_SPENDING_BOUND,
        target_funded_share: TARGET_FUNDED_SHARE,
        funded_share_at_amount: 0,
      }
  const copy = buildOutcomeCopy(inputs, successRate, supported)
  const lastBand = bands[bands.length - 1]

  return {
    primary_outcome: copy.primary_outcome,
    success_range: copy.success_range,
    trajectory: trajectoryFromPath(inputs, deterministic),
    confidence_band: bands,
    key_drivers: includeDrivers ? extractKeyDrivers(plan, inputs, seed) : [],
    behavioral_delta: null,
    assumption_snapshot: cloneAssumptions(plan.assumptions),
    cash_flow: includeCashFlow ? buildCashFlow(inputs, deterministic) : [],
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
    tax_basis: 'before_tax',
  }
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
  const result = simulatePlan(applied, options)
  if (scenario.type !== 'behavioral') return result

  const base = simulatePlan(plan, options)
  return {
    ...result,
    behavioral_delta: buildBehavioralDelta(scenario, base, result),
  }
}
