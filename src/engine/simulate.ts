import {
  householdHorizonAge,
  householdSavingsEndAge,
  primaryMember,
  retirementSpending,
} from '../data/defaults'
import type { Assumptions, Plan, Scenario } from '../types/plan'
import type {
  ConfidenceBandPoint,
  KeyDriver,
  ResultSummary,
  TrajectoryPoint,
} from '../types/result'
import { annualCashFlow } from './cashflow'
import { percentile, sortedCopy } from './percentiles'
import { createRng, drawNormal } from './rng'
import { applyScenario, buildBehavioralDelta } from './scenarios'
import { sumBuckets, withdrawFromPortfolio } from './withdrawals'

export const DEFAULT_TRIALS = 400
export const DEFAULT_SEED = 20261220

export interface SimulationOptions {
  trials?: number
  seed?: number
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

function realCashFlow(inputs: ResolvedInputs, age: number, yearIndex: number): number {
  return annualCashFlow(
    {
      plan: inputs.plan,
      currentAge: inputs.currentAge,
      retirementAge: inputs.retirementAge,
      savingsUntilAge: inputs.savingsUntilAge,
      longevityAge: inputs.longevityAge,
      annualSavings: inputs.annualSavings,
      inflation: inputs.assumptions.inflation,
    },
    age,
    yearIndex,
  )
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
  const stressYears = inputs.assumptions.sequence_stress_years ?? 0
  if (yearIndex >= start && yearIndex < start + stressYears) {
    return inputs.assumptions.sequence_stress_return ?? 0
  }
  return marketReturn
}

function projectPath(
  inputs: ResolvedInputs,
  nextReturn: () => number,
): PathResult {
  const years = inputs.longevityAge - inputs.currentAge
  const openingPortfolio = inputs.startingPortfolio
  const values = [openingPortfolio]
  let portfolio = openingPortfolio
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
    const annualReturn = returnForYear(inputs, yearIndex, nextReturn())
    portfolio = depleted ? 0 : stepPortfolio(inputs, portfolio, annualReturn, cashFlow)
    values.push(portfolio)
    if (!depleted && portfolio <= 0) {
      depleted = true
      depletionAge = age + 1
    }
  }

  return { values, depleted, depletionAge }
}

function buildDeterministicPath(inputs: ResolvedInputs): PathResult {
  return projectPath(inputs, () => inputs.assumptions.real_return)
}

function runTrials(
  inputs: ResolvedInputs,
  trials: number,
  seed: number,
): PathResult[] {
  const rng = createRng(seed)
  const results: PathResult[] = []
  for (let i = 0; i < trials; i += 1) {
    results.push(
      projectPath(inputs, () => {
        const shock = drawNormal(rng)
        return inputs.assumptions.real_return + inputs.assumptions.volatility * shock
      }),
    )
  }
  return results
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
  const inTen = Math.round(successRate * 10)
  if (successRate >= 0.95) return 'nearly all simulated paths stayed funded'
  if (successRate <= 0.05) return 'few simulated paths stayed funded'
  return `about ${inTen} in 10 simulated paths stayed funded`
}

function medianDepletionAge(trials: PathResult[], longevityAge: number): number | null {
  const ages = trials
    .map((trial) => trial.depletionAge ?? longevityAge + 1)
    .sort((a, b) => a - b)
  const median = percentile(ages, 0.5)
  return median > longevityAge ? null : Math.round(median)
}

function withPatchedPlan(
  plan: Plan,
  patch: (draft: Plan) => void,
): Plan {
  const draft: Plan = {
    ...plan,
    household: {
      ...plan.household,
      members: plan.household.members.map((member) => ({ ...member })),
    },
    goals: plan.goals.map((goal) => ({ ...goal })),
    spending: { ...plan.spending },
    asset_buckets: plan.asset_buckets.map((bucket) => ({ ...bucket })),
    assumptions: { ...plan.assumptions },
    income_streams: plan.income_streams.map((stream) => ({ ...stream })),
    scenarios: plan.scenarios.map((scenario) => ({
      ...scenario,
      overrides: { ...scenario.overrides },
    })),
  }
  patch(draft)
  return draft
}

function medianEnding(plan: Plan, trials: number, seed: number): number {
  const inputs = resolveInputs(plan)
  const results = runTrials(inputs, trials, seed)
  const endings = sortedCopy(results.map((trial) => trial.values[trial.values.length - 1] ?? 0))
  return percentile(endings, 0.5)
}

function setRetirementSpending(plan: Plan, amount: number): void {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) goal.annual_amount = amount
  plan.spending.retirement_baseline = amount
}

function extractKeyDrivers(
  plan: Plan,
  inputs: ResolvedInputs,
  seed: number,
): KeyDriver[] {
  const sensitivityTrials = 160

  const probes: Array<{
    id: string
    label: string
    value: string
    explanation: string
    delta: number
  }> = []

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
      'Growth is drawn around this real return. A half-point move changes the median ending portfolio.',
    delta: Math.abs(
      medianEnding(returnUp, sensitivityTrials, seed) -
        medianEnding(returnDown, sensitivityTrials, seed),
    ),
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
      'Wider year-to-year swings change the spread of outcomes and, through compounding, the median path.',
    delta: Math.abs(
      medianEnding(volUp, sensitivityTrials, seed) -
        medianEnding(volDown, sensitivityTrials, seed),
    ),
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
      'Spending keeps pace with inflation. Savings stay at the entered dollar amount, so higher inflation reduces their real value.',
    delta: Math.abs(
      medianEnding(inflationUp, sensitivityTrials, seed) -
        medianEnding(inflationDown, sensitivityTrials, seed),
    ),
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
    explanation:
      'A longer horizon adds years of withdrawals and more time for returns to compound.',
    delta: Math.abs(
      medianEnding(longevityUp, sensitivityTrials, seed) -
        medianEnding(longevityDown, sensitivityTrials, seed),
    ),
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
      'The annual spending goal is withdrawn in today\'s dollars from retirement through the longevity age.',
    delta: Math.abs(
      medianEnding(spendingUp, sensitivityTrials, seed) -
        medianEnding(spendingDown, sensitivityTrials, seed),
    ),
  })

  const ranked = probes.slice().sort((a, b) => b.delta - a.delta)
  const topDelta = ranked[0]?.delta ?? 0

  return ranked.map((probe) => {
    const ratio = topDelta <= 0 ? 0 : probe.delta / topDelta
    const impact = ratio >= 0.66 ? 'high' : ratio >= 0.33 ? 'medium' : 'low'
    const move =
      probe.delta < 1000
        ? 'This input currently moves the median ending value only slightly.'
        : `A modest change in this input moves the median ending value by about ${formatMoney(probe.delta)}.`
    return {
      id: probe.id,
      label: probe.label,
      value: probe.value,
      impact,
      explanation: `${probe.explanation} ${move}`,
    }
  })
}

function supportedAnnualSpending(plan: Plan): number {
  const endingAt = (amount: number) => {
    const draft = withPatchedPlan(plan, (next) => {
      setRetirementSpending(next, amount)
    })
    return deterministicEndingValue(draft)
  }

  if (endingAt(0) <= 0) return 0

  let low = 0
  let high = 400_000
  if (endingAt(high) > 0) return high

  for (let i = 0; i < 18; i += 1) {
    const mid = (low + high) / 2
    if (endingAt(mid) > 0) low = mid
    else high = mid
  }

  return Math.round(low / 1000) * 1000
}

function buildOutcomeCopy(
  inputs: ResolvedInputs,
  trials: PathResult[],
  successRate: number,
  supportedSpending: number,
): { primary_outcome: string; success_range: string } {
  const depletionAge = medianDepletionAge(trials, inputs.longevityAge)
  const funded =
    depletionAge == null
      ? `Median path stays funded through age ${inputs.longevityAge}.`
      : `Median path runs short around age ${depletionAge}.`

  return {
    primary_outcome: `Through age ${inputs.longevityAge}, ${fundedPhrase(successRate)}.`,
    success_range: `${funded} The straight-line path can support about ${formatMoney(supportedSpending)} a year of retirement spending.`,
  }
}

export function simulatePlan(
  plan: Plan,
  options: SimulationOptions = {},
): ResultSummary {
  const trials = options.trials ?? DEFAULT_TRIALS
  const seed = options.seed ?? DEFAULT_SEED
  const inputs = resolveInputs(plan)
  const deterministic = buildDeterministicPath(inputs)
  const trialResults = runTrials(inputs, trials, seed)
  const bands = summarizeBands(inputs, trialResults)
  const endings = trialResults.map(
    (trial) => trial.values[trial.values.length - 1] ?? 0,
  )
  const sortedEndings = sortedCopy(endings)
  const successRate =
    trialResults.filter((trial) => !trial.depleted && (trial.values.at(-1) ?? 0) > 0)
      .length / Math.max(1, trialResults.length)
  const meanEnding =
    endings.reduce((sum, value) => sum + value, 0) / Math.max(1, endings.length)
  const supportedSpending = supportedAnnualSpending(plan)
  const copy = buildOutcomeCopy(inputs, trialResults, successRate, supportedSpending)
  const lastBand = bands[bands.length - 1]

  return {
    primary_outcome: copy.primary_outcome,
    success_range: copy.success_range,
    trajectory: trajectoryFromPath(inputs, deterministic),
    confidence_band: bands,
    key_drivers: extractKeyDrivers(plan, inputs, seed),
    behavioral_delta: null,
    assumption_snapshot: cloneAssumptions(plan.assumptions),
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
    supported_annual_spending: supportedSpending,
    tax_basis: 'before_tax',
  }
}

export function deterministicEndingValue(plan: Plan): number {
  const inputs = resolveInputs(plan)
  return buildDeterministicPath(inputs).values.at(-1) ?? 0
}

/** Same engine for base, what-if, and behavioral scenarios. */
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
