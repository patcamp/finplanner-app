import type { Assumptions, Goal, Member, Plan } from '../types/plan'
import { DEFAULT_SCENARIOS } from './scenarios'

export const REAL_RETURN_EXPLANATION =
  'The 6.5% real return is an illustrative planning assumption for a balanced portfolio after inflation. It is not a forecast or a promised result. Year-to-year returns will vary, which is why the plan is shown as a range.'

export const ILLUSTRATIVE_ASSUMPTIONS_NOTE =
  'These figures are illustrative planning assumptions for conversation. They are not a forecast, a guarantee, or tax advice. Results are before tax and in today\'s dollars.'

export const FIRM_DEFAULT_ASSUMPTIONS: Assumptions = {
  real_return: 0.065,
  volatility: 0.12,
  inflation: 0.025,
  longevity_default: 95,
  sequence_stress_enabled: false,
  notes: 'Illustrative planning assumptions for a balanced portfolio.',
  firm_default_flag: true,
}

export const TARGET_FUNDED_SHARE = 0.9
export const SUPPORTED_SPENDING_BOUND = 5_000_000

export function createSamplePlan(now = '2026-12-20T00:00:00.000Z'): Plan {
  return {
    id: 'plan-hale',
    household: {
      id: 'hh-hale',
      primary_client_name: 'Jordan Hale',
      partner_name: 'Sam Hale',
      meeting_date: '2026-12-20',
      members: [
        {
          name: 'Jordan Hale',
          current_age: 58,
          retirement_age: 65,
          longevity_age: 95,
          role: 'primary',
        },
        {
          name: 'Sam Hale',
          current_age: 56,
          retirement_age: 64,
          longevity_age: 95,
          role: 'partner',
        },
      ],
    },
    goals: [
      {
        id: 'goal-retirement',
        type: 'retirement_spending',
        name: 'Keep the household running without a paycheck',
        priority: 'need',
        annual_amount: 140000,
        start_age: 65,
        notes: 'Retirement spending in today\'s dollars',
      },
      {
        id: 'goal-travel',
        type: 'custom',
        name: 'See the national parks while we are healthy',
        priority: 'want',
        annual_amount: 8000,
        start_age: 65,
        end_age: 75,
        notes: 'Ten years of extra travel spending',
      },
      {
        id: 'goal-legacy',
        type: 'legacy',
        name: 'Leave something for the kids',
        priority: 'wish',
        annual_amount: 250000,
        end_age: 97,
        notes: 'One-time amount at the end of the plan',
      },
    ],
    income_streams: [
      {
        id: 'income-salary-jordan',
        type: 'salary',
        owner: 'primary',
        annual_amount: 186000,
        start_age: 58,
        end_age: 64,
        inflation_adjusted: true,
        notes: 'Jordan salary',
      },
      {
        id: 'income-salary-sam',
        type: 'salary',
        owner: 'partner',
        annual_amount: 94000,
        start_age: 56,
        end_age: 63,
        inflation_adjusted: true,
        notes: 'Sam salary',
      },
      {
        id: 'income-ss-jordan',
        type: 'social_security',
        owner: 'primary',
        annual_amount: 38400,
        start_age: 67,
        inflation_adjusted: true,
        notes: 'Jordan Social Security at 67',
      },
      {
        id: 'income-ss-sam',
        type: 'social_security',
        owner: 'partner',
        annual_amount: 22800,
        start_age: 67,
        inflation_adjusted: true,
        notes: 'Sam Social Security at 67',
      },
    ],
    spending: {
      baseline_annual: 142000,
      retirement_baseline: 140000,
      survivor_spending_percent: 0.78,
    },
    asset_buckets: [
      { type: 'taxable', current_value: 280000, notes: 'Joint brokerage' },
      { type: 'tax_deferred', current_value: 1080000, notes: '401(k) and IRA' },
      { type: 'tax_free', current_value: 190000, notes: 'Roth accounts' },
    ],
    annual_savings: 26000,
    assumptions: { ...FIRM_DEFAULT_ASSUMPTIONS },
    scenarios: DEFAULT_SCENARIOS.map((scenario) => ({
      ...scenario,
      overrides: { ...scenario.overrides },
    })),
    created_at: now,
    updated_at: now,
  }
}

export function createBlankPlan(now = new Date().toISOString()): Plan {
  const sample = createSamplePlan(now)
  return {
    ...sample,
    id: `plan-${Date.now()}`,
    household: {
      id: `hh-${Date.now()}`,
      primary_client_name: 'New household',
      meeting_date: now.slice(0, 10),
      members: [
        {
          name: 'New household',
          current_age: 55,
          retirement_age: 65,
          longevity_age: 95,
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
        annual_amount: 100000,
        start_age: 65,
      },
    ],
    income_streams: [],
    spending: {
      baseline_annual: 110000,
      retirement_baseline: 100000,
      survivor_spending_percent: 0.8,
    },
    asset_buckets: [
      { type: 'taxable', current_value: 150000 },
      { type: 'tax_deferred', current_value: 650000 },
      { type: 'tax_free', current_value: 80000 },
    ],
    annual_savings: 24000,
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

export function ageOnPrimaryClock(
  primary: Member,
  member: Member,
  memberAge: number,
): number {
  return Math.round(primary.current_age + (memberAge - member.current_age))
}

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

/** Primary-client age in the year after the first spouse reaches longevity. */
export function firstDeathPrimaryAge(plan: Plan): number | null {
  const partner = partnerMember(plan)
  if (!partner) return null
  const primary = primaryMember(plan)
  const defaultLongevity = plan.assumptions.longevity_default
  const primaryDeath = memberLongevity(primary, defaultLongevity)
  const partnerDeath = ageOnPrimaryClock(
    primary,
    partner,
    memberLongevity(partner, defaultLongevity),
  )
  return Math.min(primaryDeath, partnerDeath)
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
    id: `goal-college-${Date.now()}`,
    type: 'college',
    name: 'College',
    priority: 'want',
    annual_amount: 35000,
    start_age: timing.start_age,
    end_age: timing.end_age,
    notes: 'Four years of college costs in today\'s dollars',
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

export function householdLabel(plan: Plan): string {
  const partnerName = plan.household.partner_name?.trim()
  return partnerName
    ? `${plan.household.primary_client_name} and ${partnerName}`
    : plan.household.primary_client_name
}

export function retirementGoal(plan: Plan): Goal | undefined {
  return plan.goals.find((goal) => goal.type === 'retirement_spending')
}
