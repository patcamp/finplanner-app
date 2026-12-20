import type { Plan, Scenario, ScenarioOverrides } from '../types/plan'
import type { BehavioralDelta, ResultSummary } from '../types/result'

export function clonePlan(plan: Plan): Plan {
  return {
    ...plan,
    household: {
      ...plan.household,
      members: plan.household.members.map((member) => ({ ...member })),
    },
    goals: plan.goals.map((goal) => ({ ...goal })),
    income_streams: plan.income_streams.map((stream) => ({ ...stream })),
    spending: { ...plan.spending },
    asset_buckets: plan.asset_buckets.map((bucket) => ({ ...bucket })),
    liabilities: plan.liabilities?.map((liability) => ({ ...liability })),
    assumptions: { ...plan.assumptions },
    scenarios: plan.scenarios.map((scenario) => ({
      ...scenario,
      overrides: { ...scenario.overrides },
    })),
  }
}

function setRetirementSpending(plan: Plan, amount: number): void {
  const nextAmount = Math.max(0, amount)
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) goal.annual_amount = nextAmount
  plan.spending.retirement_baseline = nextAmount
}

function currentRetirementSpending(plan: Plan): number {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  return goal?.annual_amount ?? plan.spending.retirement_baseline ?? plan.spending.baseline_annual
}

export function applyOverrides(plan: Plan, overrides: ScenarioOverrides): Plan {
  const next = clonePlan(plan)
  const member = next.household.members.find((item) => item.role === 'primary')

  if (overrides.spending_delta != null) {
    setRetirementSpending(next, currentRetirementSpending(next) + overrides.spending_delta)
  }
  if (overrides.annual_savings != null) {
    next.annual_savings = Math.max(0, overrides.annual_savings)
  }
  if (overrides.savings_delta != null) {
    next.annual_savings = Math.max(0, next.annual_savings + overrides.savings_delta)
  }
  if (member && (overrides.retirement_age != null || overrides.retirement_age_delta != null)) {
    const baseAge = member.retirement_age ?? 65
    const retirementAge = Math.max(
      member.current_age,
      overrides.retirement_age ?? baseAge + (overrides.retirement_age_delta ?? 0),
    )
    member.retirement_age = retirementAge
    const retirementGoal = next.goals.find((goal) => goal.type === 'retirement_spending')
    if (retirementGoal) retirementGoal.start_age = retirementAge
  }
  if (overrides.real_return != null) next.assumptions.real_return = overrides.real_return
  if (overrides.volatility != null) next.assumptions.volatility = overrides.volatility
  if (overrides.inflation != null) next.assumptions.inflation = overrides.inflation
  if (overrides.longevity_default != null) {
    next.assumptions.longevity_default = overrides.longevity_default
  }
  if (
    overrides.sequence_stress_years != null ||
    overrides.sequence_stress_drawdown != null ||
    overrides.sequence_stress_return != null
  ) {
    next.assumptions.sequence_stress_enabled = true
    next.assumptions.sequence_stress_years = overrides.sequence_stress_years ?? 1
    next.assumptions.sequence_stress_drawdown = overrides.sequence_stress_drawdown ?? 0.2
    next.assumptions.sequence_stress_return = overrides.sequence_stress_return ?? 0
    next.assumptions.sequence_stress_start = 'retirement'
    next.assumptions.firm_default_flag = false
    next.assumptions.notes =
      'Behavioral case: at the start of retirement, a 20% decline, then cash for the stress period, then the plan assumptions resume.'
  }

  return next
}

export function applyScenario(plan: Plan, scenario: Scenario): Plan {
  if (scenario.type === 'base') return clonePlan(plan)
  return applyOverrides(plan, scenario.overrides)
}

export function findScenario(plan: Plan, scenarioId: string): Scenario {
  return plan.scenarios.find((scenario) => scenario.id === scenarioId) ?? plan.scenarios[0]
}

function formatMoney(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1000)}k`
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
}

export function buildBehavioralDelta(
  scenario: Scenario,
  base: ResultSummary,
  stressed: ResultSummary,
): BehavioralDelta {
  const medianDelta = stressed.median_ending_value - base.median_ending_value
  const direction = medianDelta < 0 ? 'lower' : 'higher'
  return {
    scenario_name: scenario.name,
    base_range_low: base.ending_range_low,
    base_range_high: base.ending_range_high,
    scenario_range_low: stressed.ending_range_low,
    scenario_range_high: stressed.ending_range_high,
    median_ending_delta: medianDelta,
    success_rate_delta: stressed.success_rate - base.success_rate,
    summary: `${scenario.name} leaves the median ending portfolio about ${formatMoney(Math.abs(medianDelta))} ${direction} than the base plan. The middle of the range moves from ${formatMoney(base.ending_range_low)}–${formatMoney(base.ending_range_high)} to ${formatMoney(stressed.ending_range_low)}–${formatMoney(stressed.ending_range_high)}.`,
  }
}
