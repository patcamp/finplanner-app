import { RISK_MODELS } from '../data/allocation'
import {
  assumptionsMatchFirmDefaults,
  createCollegeGoal,
  createPartnerMember,
  FIRM_DEFAULT_ASSUMPTIONS,
  partnerMember,
  portfolioValue,
  primaryMember,
} from '../data/defaults'
import { bucketsFromAccounts } from '../engine/balanceSheet'
import { nyTaxPreset } from '../engine/migrate'
import { createId } from '../lib/ids'
import { rescaleSocialSecurityBenefit } from '../lib/socialSecurity'
import type {
  Account,
  AccountOwner,
  AccountType,
  AssetBucketType,
  CharitablePlan,
  EstateSettings,
  Goal,
  GoalPriority,
  IncomeStream,
  IncomeType,
  Member,
  Plan,
  RiskModel,
  RothConversionPlan,
  Scenario,
  TaxSettings,
  WithdrawalSettings,
} from '../types/plan'

function touch(plan: Plan): Plan {
  return { ...plan, updated_at: new Date().toISOString() }
}

export function setCurrentAge(plan: Plan, age: number): Plan {
  const currentAge = Math.max(18, Math.round(age))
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

export function setPrimaryLongevity(plan: Plan, age: number): Plan {
  const currentAge = primaryMember(plan).current_age
  const longevity = Math.max(Math.round(age), currentAge + 1)
  const members = plan.household.members.map((member) =>
    member.role === 'primary' ? { ...member, longevity_age: longevity } : member,
  )
  return touch({
    ...plan,
    household: { ...plan.household, members },
    assumptions: {
      ...plan.assumptions,
      longevity_default: longevity,
      firm_default_flag: false,
    },
  })
}

export function setPortfolio(plan: Plan, value: number): Plan {
  const nextValue = Math.max(0, value)
  const current = portfolioValue(plan)
  const accounts = plan.accounts ?? []
  if (accounts.length === 0) {
    const created: Account[] = [
      {
        id: 'acct-taxable',
        name: 'Taxable brokerage',
        type: 'taxable',
        owner: 'joint',
        current_value: nextValue,
        cost_basis: nextValue * 0.7,
      },
    ]
    return touch({
      ...plan,
      accounts: created,
      asset_buckets: bucketsFromAccounts(created),
    })
  }

  if (current <= 0) {
    const [first, ...rest] = accounts
    const nextAccounts = [{ ...first, current_value: nextValue }, ...rest]
    return touch({
      ...plan,
      accounts: nextAccounts,
      asset_buckets: bucketsFromAccounts(nextAccounts),
    })
  }

  const scale = nextValue / current
  const nextAccounts = accounts.map((account) => ({
    ...account,
    current_value: account.current_value * scale,
    cost_basis:
      account.cost_basis != null ? account.cost_basis * scale : account.cost_basis,
  }))
  return touch({
    ...plan,
    accounts: nextAccounts,
    concentrated_positions: (plan.concentrated_positions ?? []).map((item) => ({
      ...item,
      market_value: item.market_value * scale,
      cost_basis: item.cost_basis * scale,
    })),
    alternatives: (plan.alternatives ?? []).map((item) => ({
      ...item,
      nav: item.nav * scale,
    })),
    asset_buckets: bucketsFromAccounts(nextAccounts),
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

export function setBaselineSpending(plan: Plan, value: number): Plan {
  return touch({
    ...plan,
    spending: { ...plan.spending, baseline_annual: Math.max(0, value) },
  })
}

export function setSurvivorSpending(plan: Plan, percent: number): Plan {
  const next = Math.min(1, Math.max(0, percent))
  return touch({
    ...plan,
    spending: { ...plan.spending, survivor_spending_percent: next },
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

export function updateAccount(plan: Plan, accountId: string, patch: Partial<Account>): Plan {
  const accounts = plan.accounts.map((account) =>
    account.id === accountId
      ? {
          ...account,
          ...patch,
          current_value:
            patch.current_value != null
              ? Math.max(0, patch.current_value)
              : account.current_value,
        }
      : account,
  )
  return touch({ ...plan, accounts, asset_buckets: bucketsFromAccounts(accounts) })
}

export function addAccount(plan: Plan, type: AccountType = 'taxable'): Plan {
  const account: Account = {
    id: createId('acct'),
    name: type === 'traditional' ? 'Traditional IRA or 401(k)' : type === 'roth' ? 'Roth' : 'Account',
    type,
    owner: 'joint',
    current_value: 0,
    cost_basis: type === 'taxable' ? 0 : undefined,
  }
  const accounts = [...plan.accounts, account]
  return touch({ ...plan, accounts, asset_buckets: bucketsFromAccounts(accounts) })
}

export function removeAccount(plan: Plan, accountId: string): Plan {
  const accounts = plan.accounts.filter((account) => account.id !== accountId)
  return touch({ ...plan, accounts, asset_buckets: bucketsFromAccounts(accounts) })
}

export function setTaxSettings(plan: Plan, patch: Partial<TaxSettings>): Plan {
  const tax = { ...plan.tax, ...patch }
  if (patch.state_preset === 'ny_nyc') Object.assign(tax, nyTaxPreset())
  if (patch.state_preset === 'none') {
    tax.state_ordinary_rate = 0
    tax.state_ltcg_rate = 0
  }
  return touch({ ...plan, tax })
}

export function setWithdrawalSettings(plan: Plan, patch: Partial<WithdrawalSettings>): Plan {
  return touch({ ...plan, withdrawals: { ...plan.withdrawals, ...patch } })
}

export function setRothPlan(plan: Plan, patch: Partial<RothConversionPlan>): Plan {
  return touch({ ...plan, roth_conversion: { ...plan.roth_conversion, ...patch } })
}

export function setEstateSettings(plan: Plan, patch: Partial<EstateSettings>): Plan {
  return touch({ ...plan, estate: { ...plan.estate, ...patch } })
}

export function setCharitablePlan(plan: Plan, patch: Partial<CharitablePlan>): Plan {
  return touch({ ...plan, charitable: { ...plan.charitable, ...patch } })
}

export function setRiskModel(plan: Plan, model: RiskModel): Plan {
  const preset = RISK_MODELS[model]
  return touch({
    ...plan,
    allocation: { ...plan.allocation, risk_model: model },
    assumptions: {
      ...plan.assumptions,
      real_return: preset.real_return,
      volatility: preset.volatility,
      firm_default_flag: false,
    },
  })
}

export function setAccountOwner(plan: Plan, accountId: string, owner: AccountOwner): Plan {
  return updateAccount(plan, accountId, { owner })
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

export function addGoal(plan: Plan, type: Goal['type'] = 'custom'): Plan {
  if (type === 'college') return upsertGoal(plan, createCollegeGoal(plan))
  const currentAge = primaryMember(plan).current_age
  const goal: Goal = {
    id: createId('goal'),
    type,
    name: type === 'legacy' ? 'Legacy' : type === 'major_purchase' ? 'Major purchase' : 'New goal',
    priority: type === 'legacy' ? 'wish' : 'want',
    annual_amount: type === 'legacy' ? 250000 : 10000,
    start_age: currentAge,
    end_age: type === 'legacy' ? plan.assumptions.longevity_default : currentAge,
  }
  return upsertGoal(plan, goal)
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

export function setGoalPriority(plan: Plan, goalId: string, priority: GoalPriority): Plan {
  return touch({
    ...plan,
    goals: plan.goals.map((goal) =>
      goal.id === goalId ? { ...goal, priority } : goal,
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
  timing: { start_age?: number; end_age?: number; start_year?: number; end_year?: number },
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
      return {
        ...goal,
        start_age: nextStart,
        end_age: nextEnd,
        start_year: timing.start_year ?? goal.start_year,
        end_year: timing.end_year ?? goal.end_year,
      }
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
    spending: {
      ...plan.spending,
      survivor_spending_percent: plan.spending.survivor_spending_percent ?? 0.8,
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
    const currentAge = Math.max(18, nextValue)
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
  IncomeType,
  { amount: number; inflation_adjusted: boolean; label: string }
> = {
  salary: {
    amount: 120000,
    inflation_adjusted: true,
    label: 'Salary',
  },
  social_security: {
    amount: 36000,
    inflation_adjusted: true,
    label: 'Social Security',
  },
  pension: {
    amount: 24000,
    inflation_adjusted: true,
    label: 'Pension',
  },
  other: {
    amount: 12000,
    inflation_adjusted: false,
    label: 'Other income',
  },
}

export function addIncomeStream(plan: Plan, type: IncomeType): Plan {
  const defaults = INCOME_DEFAULTS[type]
  const currentAge = primaryMember(plan).current_age
  const retirementAge = primaryMember(plan).retirement_age ?? 65
  const stream: IncomeStream = {
    id: createId(`income-${type}`),
    type,
    owner: 'primary',
    annual_amount: defaults.amount,
    start_age: currentAge,
    inflation_adjusted: defaults.inflation_adjusted,
    notes: defaults.label,
  }
  if (type === 'salary') {
    stream.start_age = currentAge
    stream.end_age = Math.max(currentAge, retirementAge - 1)
  }
  if (type === 'social_security') {
    stream.start_age = Math.max(currentAge, 67)
  }
  if (type === 'pension') {
    stream.start_age = Math.max(currentAge, retirementAge)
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
    income_streams: plan.income_streams.map((stream) => {
      if (stream.id !== streamId) return stream
      const next = {
        ...stream,
        ...patch,
        annual_amount:
          patch.annual_amount != null
            ? Math.max(0, patch.annual_amount)
            : stream.annual_amount,
        start_age:
          patch.start_age != null ? Math.round(patch.start_age) : stream.start_age,
        end_age:
          patch.end_age != null
            ? Math.round(patch.end_age)
            : patch.end_age === undefined && 'end_age' in patch
              ? undefined
              : stream.end_age,
      }
      if (
        stream.type === 'social_security' &&
        patch.start_age != null &&
        patch.annual_amount == null
      ) {
        next.annual_amount = rescaleSocialSecurityBenefit(
          stream.annual_amount,
          stream.start_age,
          next.start_age,
        )
      }
      return next
    }),
  })
}

export function removeIncomeStream(plan: Plan, streamId: string): Plan {
  return touch({
    ...plan,
    income_streams: plan.income_streams.filter((stream) => stream.id !== streamId),
  })
}

export function saveNamedScenario(plan: Plan, name: string): Plan {
  const scenario: Scenario = {
    id: createId('scenario'),
    name: name.trim() || 'Saved scenario',
    type: 'what_if',
    overrides: {
      retirement_spending:
        plan.goals.find((goal) => goal.type === 'retirement_spending')?.annual_amount ??
        plan.spending.retirement_baseline,
      retirement_age: primaryMember(plan).retirement_age,
      annual_savings: plan.annual_savings,
    },
  }
  return touch({
    ...plan,
    scenarios: [...plan.scenarios, scenario],
  })
}

export function removeScenario(plan: Plan, scenarioId: string): Plan {
  return touch({
    ...plan,
    scenarios: plan.scenarios.filter(
      (scenario) => scenario.id !== scenarioId || scenario.type === 'base',
    ),
  })
}
