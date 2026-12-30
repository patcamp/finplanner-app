import { DEFAULT_SCENARIOS } from '../data/scenarios'
import { rescaleSocialSecurityBenefit } from '../lib/socialSecurity'
import type { Plan, Scenario, ScenarioOverrides } from '../types/plan'
import type { BehavioralDelta, ResultSummary } from '../types/result'
import { migratePlanShape } from './migrate'

export function clonePlan(plan: Plan): Plan {
  const ready = migratePlanShape(plan)
  return {
    ...ready,
    household: {
      ...ready.household,
      members: ready.household.members.map((member) => ({ ...member })),
    },
    goals: ready.goals.map((goal) => ({ ...goal })),
    income_streams: ready.income_streams.map((stream) => ({ ...stream })),
    spending: { ...ready.spending },
    asset_buckets: ready.asset_buckets.map((bucket) => ({ ...bucket })),
    accounts: ready.accounts.map((account) => ({ ...account })),
    real_estate: ready.real_estate.map((item) => ({ ...item })),
    businesses: ready.businesses.map((item) => ({ ...item })),
    concentrated_positions: ready.concentrated_positions.map((item) => ({ ...item })),
    alternatives: ready.alternatives.map((item) => ({ ...item })),
    insurance: ready.insurance.map((item) => ({ ...item })),
    liabilities: ready.liabilities?.map((liability) => ({ ...liability })),
    assumptions: { ...ready.assumptions },
    tax: { ...ready.tax },
    withdrawals: { ...ready.withdrawals },
    roth_conversion: { ...ready.roth_conversion },
    estate: { ...ready.estate },
    charitable: { ...ready.charitable },
    allocation: {
      ...ready.allocation,
      advisory_fee_tiers: ready.allocation.advisory_fee_tiers.map((tier) => ({ ...tier })),
    },
    stress: { ...ready.stress },
    scenarios: ready.scenarios.map((scenario) => ({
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

function enableStress(plan: Plan, notes: string): void {
  plan.assumptions.sequence_stress_enabled = true
  plan.assumptions.sequence_stress_start = 'retirement'
  plan.assumptions.firm_default_flag = false
  plan.assumptions.notes = notes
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
    enableStress(
      next,
      'Behavioral case: at the start of retirement, a 20% decline, then a year in cash, then the plan assumptions resume.',
    )
    next.assumptions.behavioral_case = 'cash_after_drop'
    next.assumptions.sequence_stress_years = overrides.sequence_stress_years ?? 1
    next.assumptions.sequence_stress_drawdown = overrides.sequence_stress_drawdown ?? 0.2
    next.assumptions.sequence_stress_return = overrides.sequence_stress_return ?? 0
  }
  if (overrides.behavioral_case === 'retirement_downturn') {
    enableStress(
      next,
      'Behavioral case: the first three retirement years follow a downturn path of -15%, -8%, then +2% real returns.',
    )
    next.assumptions.behavioral_case = 'retirement_downturn'
  }
  if (overrides.behavioral_case === 'crash_2008') {
    enableStress(
      next,
      'Historical-style case: a 2008-like decline at retirement, then a partial recovery. Illustrative, not a replay of market history.',
    )
    next.assumptions.behavioral_case = 'crash_2008'
  }
  if (overrides.behavioral_case === 'inflation_1970s') {
    enableStress(
      next,
      'Historical-style case: a 1970s-like stretch of high inflation and low real returns at retirement.',
    )
    next.assumptions.behavioral_case = 'inflation_1970s'
    next.assumptions.inflation = Math.max(next.assumptions.inflation, 0.06)
  }
  if (overrides.behavioral_case === 'long_term_care') {
    next.assumptions.behavioral_case = 'long_term_care'
    next.assumptions.firm_default_flag = false
    next.assumptions.notes =
      'A long-term-care event adds several years of extra cost later in the plan.'
  }
  if (overrides.behavioral_case === 'early_death_primary') {
    next.assumptions.behavioral_case = 'early_death_primary'
    const primary = next.household.members.find((item) => item.role === 'primary')
    if (primary) primary.longevity_age = Math.max(primary.current_age + 1, next.stress.early_death_age)
    next.assumptions.notes =
      'The primary client dies earlier than planned. Survivor spending, Social Security, and life insurance are applied.'
  }
  if (overrides.behavioral_case === 'early_death_spouse') {
    next.assumptions.behavioral_case = 'early_death_spouse'
    const partner = next.household.members.find((item) => item.role === 'partner')
    if (partner) partner.longevity_age = Math.max(partner.current_age + 1, next.stress.early_death_age)
    next.assumptions.notes =
      'The spouse dies earlier than planned. Survivor spending, Social Security, and life insurance are applied.'
  }
  if (overrides.opening_drawdown != null && overrides.opening_drawdown > 0) {
    next.assumptions.opening_drawdown = overrides.opening_drawdown
    next.assumptions.firm_default_flag = false
    next.assumptions.notes = `A ${Math.round(overrides.opening_drawdown * 100)}% market drop in the first plan year. Later years use the plan assumptions.`
  }
  if (overrides.purchase_amount != null && overrides.purchase_amount > 0) {
    const age = overrides.purchase_age ?? member?.retirement_age ?? member?.current_age ?? 65
    next.goals = [
      ...next.goals,
      {
        id: 'scenario-purchase',
        type: 'major_purchase',
        name: 'Vacation home',
        priority: 'want',
        annual_amount: overrides.purchase_amount,
        start_age: age,
        end_age: age,
      },
    ]
  }
  if (overrides.roth_conversion_enabled != null) {
    next.roth_conversion = { ...next.roth_conversion, enabled: overrides.roth_conversion_enabled }
  }
  if (overrides.behavioral_case === 'concentrated_drawdown') {
    enableStress(
      next,
      'The concentrated stock position falls 50% at retirement and stays at the lower value.',
    )
    next.assumptions.behavioral_case = 'concentrated_drawdown'
  }

  return next
}

export function applyScenario(plan: Plan, scenario: Scenario): Plan {
  if (scenario.type === 'base') return clonePlan(plan)
  const next = applyOverrides(plan, scenario.overrides)
  if (scenario.overrides.retirement_state) {
    next.tax = { ...next.tax, retirement_state: scenario.overrides.retirement_state }
  }
  if (scenario.id === 'scenario-move-florida') {
    next.tax = { ...next.tax, retirement_state: 'fl' }
    next.assumptions.notes =
      'At retirement the household becomes Florida residents. New York tax stops and Florida has no income tax.'
  }
  return next
}

export function findScenario(plan: Plan, scenarioId: string): Scenario {
  return (
    plan.scenarios.find((scenario) => scenario.id === scenarioId) ??
    DEFAULT_SCENARIOS.find((scenario) => scenario.id === scenarioId) ??
    plan.scenarios[0]
  )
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
  const fundedDirection =
    Math.abs(fundedDelta) < 0.005
      ? 'the same as'
      : fundedDelta < 0
        ? 'fewer than'
        : 'more than'
  return {
    scenario_name: scenario.name,
    base_success_rate: base.success_rate,
    scenario_success_rate: stressed.success_rate,
    success_rate_delta: fundedDelta,
    base_supported_spending: base.supported_annual_spending,
    scenario_supported_spending: stressed.supported_annual_spending,
    supported_spending_delta: spendingDelta,
    summary: `${scenario.name} leaves ${fundedPhrase(stressed.success_rate)} funded, ${fundedDirection} the base plan at ${fundedPhrase(base.success_rate)}. Supported spending moves from ${formatMoney(base.supported_annual_spending)} to ${formatMoney(stressed.supported_annual_spending)} a year.`,
  }
}
