import type { Assumptions, Goal, Member, Plan } from '../types/plan'
import { DEFAULT_SCENARIOS } from './scenarios'

export const REAL_RETURN_EXPLANATION =
  'The 6.5% real return is a planning assumption for a balanced portfolio after inflation. It is not a forecast or a promised result. Year-to-year returns will vary, which is why the plan is shown as a range.'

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

export function partnerMember(plan: Plan): Member | undefined {
  return plan.household.members.find((member) => member.role === 'partner')
}

export function memberLongevity(member: Member, defaultLongevity: number): number {
  return Math.round(member.longevity_age ?? defaultLongevity)
}

/** Convert a member's age onto the primary client's age clock. */
export function ageOnPrimaryClock(
  primary: Member,
  member: Member,
  memberAge: number,
): number {
  return Math.round(primary.current_age + (memberAge - member.current_age))
}

/**
 * Primary-client age when the last household member reaches longevity.
 * A younger partner with a long horizon extends the projection.
 */
export function householdHorizonAge(plan: Plan): number {
  const primary = primaryMember(plan)
  const defaultLongevity = plan.assumptions.longevity_default
  let horizon = primary.current_age + 1

  for (const member of plan.household.members) {
    if (member.role === 'dependent') continue
    const yearsLeft = Math.max(
      1,
      memberLongevity(member, defaultLongevity) - Math.round(member.current_age),
    )
    horizon = Math.max(horizon, Math.round(primary.current_age) + yearsLeft)
  }

  return horizon
}

/** Primary-client age when household savings stop: the later retirement. */
export function householdSavingsEndAge(plan: Plan): number {
  const primary = primaryMember(plan)
  let endAge = Math.round(primary.retirement_age ?? 65)

  for (const member of plan.household.members) {
    if (member.role === 'dependent') continue
    const retirementAge = Math.round(member.retirement_age ?? 65)
    endAge = Math.max(endAge, ageOnPrimaryClock(primary, member, retirementAge))
  }

  return Math.max(endAge, Math.round(primary.current_age))
}

export function defaultCollegeTiming(currentAge: number): {
  start_age: number
  end_age: number
} {
  const start_age = Math.round(currentAge) + 6
  return { start_age, end_age: start_age + 3 }
}

export function createCollegeGoal(plan: Plan): Goal {
  const timing = defaultCollegeTiming(primaryMember(plan).current_age)
  return {
    id: 'goal-college',
    type: 'college',
    name: 'College',
    priority: 'want',
    annual_amount: 35000,
    start_age: timing.start_age,
    end_age: timing.end_age,
    notes: 'Four years of college costs in today\'s dollars, starting six years from now',
  }
}

export function createPartnerMember(plan: Plan): Member {
  const primary = primaryMember(plan)
  return {
    name: plan.household.partner_name?.trim() || 'Partner',
    current_age: Math.max(30, Math.round(primary.current_age) - 2),
    retirement_age: 65,
    longevity_age: plan.assumptions.longevity_default,
    role: 'partner',
  }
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
