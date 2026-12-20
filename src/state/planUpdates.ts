import {
  assumptionsMatchFirmDefaults,
  FIRM_DEFAULT_ASSUMPTIONS,
  portfolioValue,
} from '../data/defaults'
import type { AssetBucketType, Goal, Plan } from '../types/plan'

function touch(plan: Plan): Plan {
  return { ...plan, updated_at: new Date().toISOString() }
}

export function setCurrentAge(plan: Plan, age: number): Plan {
  const currentAge = Math.round(age)
  const members = plan.household.members.map((member) => {
    if (member.role !== 'primary') return member
    const retirementAge = Math.max(member.retirement_age ?? 65, currentAge)
    return { ...member, current_age: currentAge, retirement_age: retirementAge }
  })
  const longevity = Math.max(plan.assumptions.longevity_default, currentAge + 1)
  return touch({
    ...plan,
    household: { ...plan.household, members },
    assumptions: {
      ...plan.assumptions,
      longevity_default: longevity,
      firm_default_flag: assumptionsMatchFirmDefaults({
        ...plan.assumptions,
        longevity_default: longevity,
      }),
    },
  })
}

export function setRetirementAge(plan: Plan, age: number): Plan {
  const currentAge =
    plan.household.members.find((member) => member.role === 'primary')
      ?.current_age ?? 0
  const retirementAge = Math.max(Math.round(age), currentAge)
  const members = plan.household.members.map((member) =>
    member.role === 'primary'
      ? { ...member, retirement_age: retirementAge }
      : member,
  )
  const goals = plan.goals.map((goal) =>
    goal.type === 'retirement_spending'
      ? { ...goal, start_age: retirementAge }
      : goal,
  )
  return touch({
    ...plan,
    household: { ...plan.household, members },
    goals,
  })
}

export function setPortfolio(plan: Plan, value: number): Plan {
  const nextValue = Math.max(0, value)
  const current = portfolioValue(plan)
  if (plan.asset_buckets.length === 0) {
    return touch({
      ...plan,
      asset_buckets: [{ type: 'taxable', current_value: nextValue }],
    })
  }

  if (current <= 0) {
    const [first, ...rest] = plan.asset_buckets
    return touch({
      ...plan,
      asset_buckets: [{ ...first, current_value: nextValue }, ...rest],
    })
  }

  const scale = nextValue / current
  return touch({
    ...plan,
    asset_buckets: plan.asset_buckets.map((bucket) => ({
      ...bucket,
      current_value: bucket.current_value * scale,
    })),
  })
}

export function setAnnualSavings(plan: Plan, value: number): Plan {
  return touch({ ...plan, annual_savings: Math.max(0, value) })
}

export function setRetirementSpending(plan: Plan, value: number): Plan {
  const amount = Math.max(0, value)
  return touch({
    ...plan,
    goals: plan.goals.map((goal) =>
      goal.type === 'retirement_spending'
        ? { ...goal, annual_amount: amount }
        : goal,
    ),
    spending: { ...plan.spending, retirement_baseline: amount },
  })
}

export function setAssumption<K extends keyof Plan['assumptions']>(
  plan: Plan,
  key: K,
  value: Plan['assumptions'][K],
): Plan {
  const assumptions = { ...plan.assumptions, [key]: value }
  assumptions.firm_default_flag = assumptionsMatchFirmDefaults(assumptions)
  return touch({ ...plan, assumptions })
}

export function setBucketValue(
  plan: Plan,
  type: AssetBucketType,
  value: number,
): Plan {
  const nextValue = Math.max(0, value)
  const existing = plan.asset_buckets.some((bucket) => bucket.type === type)
  const asset_buckets = existing
    ? plan.asset_buckets.map((bucket) =>
        bucket.type === type ? { ...bucket, current_value: nextValue } : bucket,
      )
    : [...plan.asset_buckets, { type, current_value: nextValue }]
  return touch({ ...plan, asset_buckets })
}

export function upsertGoal(plan: Plan, goal: Goal): Plan {
  const exists = plan.goals.some((item) => item.id === goal.id)
  return touch({
    ...plan,
    goals: exists
      ? plan.goals.map((item) => (item.id === goal.id ? goal : item))
      : [...plan.goals, goal],
  })
}

export function removeGoal(plan: Plan, goalId: string): Plan {
  return touch({
    ...plan,
    goals: plan.goals.filter((goal) => goal.id !== goalId),
  })
}

export function setGoalAmount(plan: Plan, goalId: string, amount: number): Plan {
  return touch({
    ...plan,
    goals: plan.goals.map((goal) =>
      goal.id === goalId ? { ...goal, annual_amount: Math.max(0, amount) } : goal,
    ),
  })
}

export function resetAssumptions(plan: Plan): Plan {
  const currentAge =
    plan.household.members.find((member) => member.role === 'primary')
      ?.current_age ?? 0
  return touch({
    ...plan,
    assumptions: {
      ...FIRM_DEFAULT_ASSUMPTIONS,
      longevity_default: Math.max(
        FIRM_DEFAULT_ASSUMPTIONS.longevity_default,
        currentAge + 1,
      ),
    },
  })
}
