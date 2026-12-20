import type { Assumptions, Plan } from '../types/plan'
import { DEFAULT_SCENARIOS } from './scenarios'

export const FIRM_DEFAULT_ASSUMPTIONS: Assumptions = {
  real_return: 0.065,
  volatility: 0.12,
  inflation: 0.025,
  longevity_default: 95,
  sequence_stress_enabled: false,
  notes: 'Firm standard evidence-based assumptions',
  firm_default_flag: true,
}

export function createSamplePlan(now = '2026-12-20T00:00:00.000Z'): Plan {
  return {
    id: 'plan-sample',
    household: {
      id: 'hh-sample',
      primary_client_name: 'Sample Client',
      meeting_date: '2026-12-20',
      members: [
        {
          name: 'Sample',
          current_age: 52,
          retirement_age: 65,
          role: 'primary',
        },
      ],
    },
    goals: [
      {
        id: 'goal-retirement',
        type: 'retirement_spending',
        name: 'Retirement lifestyle',
        priority: 'need',
        annual_amount: 120000,
        start_age: 65,
        notes: 'Spending target in today\'s dollars',
      },
    ],
    income_streams: [],
    spending: {
      baseline_annual: 95000,
      retirement_baseline: 120000,
    },
    asset_buckets: [
      { type: 'taxable', current_value: 600000, notes: 'Taxable savings' },
      { type: 'tax_deferred', current_value: 1200000, notes: 'Retirement accounts' },
      { type: 'tax_free', current_value: 0, notes: 'Roth or similar' },
    ],
    annual_savings: 36000,
    assumptions: { ...FIRM_DEFAULT_ASSUMPTIONS },
    scenarios: DEFAULT_SCENARIOS.map((scenario) => ({
      ...scenario,
      overrides: { ...scenario.overrides },
    })),
    created_at: now,
    updated_at: now,
  }
}

export function portfolioValue(plan: Plan): number {
  return plan.asset_buckets.reduce((sum, bucket) => sum + bucket.current_value, 0)
}

export function primaryMember(plan: Plan) {
  return (
    plan.household.members.find((member) => member.role === 'primary') ??
    plan.household.members[0]
  )
}

export function retirementSpending(plan: Plan): number {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  return (
    goal?.annual_amount ??
    plan.spending.retirement_baseline ??
    plan.spending.baseline_annual
  )
}

export function assumptionsMatchFirmDefaults(assumptions: Assumptions): boolean {
  return (
    assumptions.real_return === FIRM_DEFAULT_ASSUMPTIONS.real_return &&
    assumptions.volatility === FIRM_DEFAULT_ASSUMPTIONS.volatility &&
    assumptions.inflation === FIRM_DEFAULT_ASSUMPTIONS.inflation &&
    assumptions.longevity_default === FIRM_DEFAULT_ASSUMPTIONS.longevity_default &&
    assumptions.sequence_stress_enabled === false
  )
}
