import {
  assumptionsMatchFirmDefaults,
  createPartnerMember,
  FIRM_DEFAULT_ASSUMPTIONS,
  partnerMember,
  portfolioValue,
  primaryMember,
} from '../data/defaults'
import type {
  AssetBucketType,
  Goal,
  IncomeStream,
  IncomeType,
  Member,
  Plan,
} from '../types/plan'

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
  const currentAge = primaryMember(plan)?.current_age ?? 0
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

export function setClientName(plan: Plan, name: string): Plan {
  const members = plan.household.members.map((member) =>
    member.role === 'primary' ? { ...member, name: name.trim() || member.name } : member,
  )
  return touch({
    ...plan,
    household: {
      ...plan.household,
      primary_client_name: name,
      members,
    },
  })
}

export function setPartnerName(plan: Plan, name: string): Plan {
  const members = plan.household.members.map((member) =>
    member.role === 'partner' ? { ...member, name: name.trim() || member.name } : member,
  )
  return touch({
    ...plan,
    household: {
      ...plan.household,
      partner_name: name,
      members,
    },
  })
}

export function setMeetingDate(plan: Plan, meetingDate: string): Plan {
  return touch({
    ...plan,
    household: { ...plan.household, meeting_date: meetingDate },
  })
}

export function setGoalName(plan: Plan, goalId: string, name: string): Plan {
  return touch({
    ...plan,
    goals: plan.goals.map((goal) =>
      goal.id === goalId ? { ...goal, name } : goal,
    ),
  })
}

export function setGoalTiming(
  plan: Plan,
  goalId: string,
  timing: { start_age?: number; end_age?: number },
): Plan {
  return touch({
    ...plan,
    goals: plan.goals.map((goal) => {
      if (goal.id !== goalId) return goal
      const start =
        timing.start_age != null ? Math.round(timing.start_age) : goal.start_age
      const end = timing.end_age != null ? Math.round(timing.end_age) : goal.end_age
      const nextStart = start
      const nextEnd =
        end != null && nextStart != null ? Math.max(end, nextStart) : end
      return { ...goal, start_age: nextStart, end_age: nextEnd }
    }),
  })
}

function updateMember(
  plan: Plan,
  role: Member['role'],
  patch: Partial<Member>,
): Plan {
  return touch({
    ...plan,
    household: {
      ...plan.household,
      members: plan.household.members.map((member) =>
        member.role === role ? { ...member, ...patch } : member,
      ),
    },
  })
}

export function addPartner(plan: Plan): Plan {
  if (partnerMember(plan)) return plan
  const partner = createPartnerMember(plan)
  return touch({
    ...plan,
    household: {
      ...plan.household,
      partner_name: plan.household.partner_name || partner.name,
      members: [...plan.household.members, partner],
    },
  })
}

export function removePartner(plan: Plan): Plan {
  return touch({
    ...plan,
    household: {
      ...plan.household,
      partner_name: undefined,
      members: plan.household.members.filter((member) => member.role !== 'partner'),
    },
    income_streams: plan.income_streams.map((stream) =>
      stream.owner === 'partner' ? { ...stream, owner: 'primary' } : stream,
    ),
  })
}

export function setPartnerAge(
  plan: Plan,
  field: 'current_age' | 'retirement_age' | 'longevity_age',
  value: number,
): Plan {
  const partner = partnerMember(plan)
  if (!partner) return plan
  const nextValue = Math.round(value)
  if (field === 'current_age') {
    const currentAge = Math.max(30, nextValue)
    return updateMember(plan, 'partner', {
      current_age: currentAge,
      retirement_age: Math.max(partner.retirement_age ?? 65, currentAge),
      longevity_age: Math.max(partner.longevity_age ?? plan.assumptions.longevity_default, currentAge + 1),
    })
  }
  if (field === 'retirement_age') {
    return updateMember(plan, 'partner', {
      retirement_age: Math.max(nextValue, partner.current_age),
    })
  }
  return updateMember(plan, 'partner', {
    longevity_age: Math.max(nextValue, partner.current_age + 1),
  })
}

const INCOME_DEFAULTS: Record<
  Exclude<IncomeType, 'salary'>,
  { amount: number; startOffset: number; inflation_adjusted: boolean; label: string }
> = {
  social_security: {
    amount: 36000,
    startOffset: 15,
    inflation_adjusted: true,
    label: 'Social Security',
  },
  pension: {
    amount: 24000,
    startOffset: 13,
    inflation_adjusted: false,
    label: 'Pension',
  },
  other: {
    amount: 12000,
    startOffset: 0,
    inflation_adjusted: false,
    label: 'Other income',
  },
}

export function addIncomeStream(
  plan: Plan,
  type: Exclude<IncomeType, 'salary'>,
): Plan {
  const defaults = INCOME_DEFAULTS[type]
  const currentAge = primaryMember(plan).current_age
  const stream: IncomeStream = {
    id: `income-${type}-${Date.now()}`,
    type,
    owner: 'primary',
    annual_amount: defaults.amount,
    start_age: Math.max(currentAge, currentAge + defaults.startOffset),
    inflation_adjusted: defaults.inflation_adjusted,
    notes: defaults.label,
  }
  if (type === 'social_security') {
    stream.start_age = Math.max(currentAge, 67)
  }
  if (type === 'pension') {
    stream.start_age = Math.max(currentAge, primaryMember(plan).retirement_age ?? 65)
  }
  return touch({
    ...plan,
    income_streams: [...plan.income_streams, stream],
  })
}

export function updateIncomeStream(
  plan: Plan,
  streamId: string,
  patch: Partial<IncomeStream>,
): Plan {
  return touch({
    ...plan,
    income_streams: plan.income_streams.map((stream) =>
      stream.id === streamId
        ? {
            ...stream,
            ...patch,
            annual_amount:
              patch.annual_amount != null
                ? Math.max(0, patch.annual_amount)
                : stream.annual_amount,
            start_age:
              patch.start_age != null ? Math.round(patch.start_age) : stream.start_age,
          }
        : stream,
    ),
  })
}

export function removeIncomeStream(plan: Plan, streamId: string): Plan {
  return touch({
    ...plan,
    income_streams: plan.income_streams.filter((stream) => stream.id !== streamId),
  })
}
