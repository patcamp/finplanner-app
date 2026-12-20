import { rescaleSocialSecurityBenefit } from '../lib/socialSecurity'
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

function applySocialSecurityClaimAge(plan: Plan, claimAge: number): void {
  const nextAge = Math.min(70, Math.max(62, Math.round(claimAge)))
  plan.income_streams = plan.income_streams.map((stream) => {
    if (stream.type !== 'social_security') return stream
    return {
      ...stream,
      annual_amount: rescaleSocialSecurityBenefit(
        stream.annual_amount,
        stream.start_age,
        nextAge,
      ),
      start_age: nextAge,
    }
  })
}

export function applyOverrides(plan: Plan, overrides: ScenarioOverrides): Plan {
  const next = clonePlan(plan)
  const member = next.household.members.find((item) => item.role === 'primary')

  if (overrides.retirement_spending != null) {
    setRetirementSpending(next, overrides.retirement_spending)
  }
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
  if (overrides.social_security_claim_age != null) {
    applySocialSecurityClaimAge(next, overrides.social_security_claim_age)
  }
  if (overrides.behavioral_case === 'cash_after_drop' || overrides.sequence_stress_years != null) {
    next.assumptions.sequence_stress_enabled = true
    next.assumptions.behavioral_case = 'cash_after_drop'
    next.assumptions.sequence_stress_years = overrides.sequence_stress_years ?? 1
    next.assumptions.sequence_stress_drawdown = overrides.sequence_stress_drawdown ?? 0.2
    next.assumptions.sequence_stress_return = overrides.sequence_stress_return ?? 0
    next.assumptions.sequence_stress_start = 'retirement'
    next.assumptions.firm_default_flag = false
    next.assumptions.notes =
      'Behavioral case: at the start of retirement, a 20% decline, then a year in cash, then the plan assumptions resume.'
  }
  if (overrides.behavioral_case === 'retirement_downturn') {
    next.assumptions.sequence_stress_enabled = true
    next.assumptions.behavioral_case = 'retirement_downturn'
    next.assumptions.sequence_stress_start = 'retirement'
    next.assumptions.firm_default_flag = false
    next.assumptions.notes =
      'Behavioral case: the first three retirement years follow a downturn path of -15%, -8%, then +2% real returns.'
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

function fundedPhrase(rate: number): string {
  return `${Math.round(rate * 100)}% of paths`
}

export function buildBehavioralDelta(
  scenario: Scenario,
  base: ResultSummary,
  stressed: ResultSummary,
): BehavioralDelta {
  const fundedDelta = stressed.success_rate - base.success_rate
  const spendingDelta = stressed.supported_annual_spending - base.supported_annual_spending
  const fundedDirection = fundedDelta < 0 ? 'fewer' : 'more'
  return {
    scenario_name: scenario.name,
    base_success_rate: base.success_rate,
    scenario_success_rate: stressed.success_rate,
    success_rate_delta: fundedDelta,
    base_supported_spending: base.supported_annual_spending,
    scenario_supported_spending: stressed.supported_annual_spending,
    supported_spending_delta: spendingDelta,
    summary: `${scenario.name} leaves ${fundedPhrase(stressed.success_rate)} funded, ${fundedDirection} than the base plan at ${fundedPhrase(base.success_rate)}. Supported spending moves from ${formatMoney(base.supported_annual_spending)} to ${formatMoney(stressed.supported_annual_spending)} a year.`,
  }
}
