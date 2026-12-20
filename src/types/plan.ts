export type GoalType =
  | 'retirement_spending'
  | 'college'
  | 'legacy'
  | 'major_purchase'
  | 'custom'

export type GoalPriority = 'need' | 'want' | 'wish'

export type MemberRole = 'primary' | 'partner' | 'dependent'

export type IncomeType = 'salary' | 'pension' | 'social_security' | 'other'

export type AssetBucketType = 'taxable' | 'tax_deferred' | 'tax_free' | 'other'

export type ScenarioType = 'base' | 'what_if' | 'behavioral'

export interface Member {
  name: string
  current_age: number
  retirement_age?: number
  longevity_age?: number
  role: MemberRole
}

export interface Household {
  id: string
  primary_client_name: string
  partner_name?: string
  meeting_date?: string
  members: Member[]
}

export interface Goal {
  id: string
  type: GoalType
  name: string
  priority: GoalPriority
  annual_amount: number
  start_age?: number
  end_age?: number
  notes?: string
}

export interface IncomeStream {
  id: string
  type: IncomeType
  owner?: string
  annual_amount: number
  start_age: number
  inflation_adjusted: boolean
  notes?: string
}

export interface Spending {
  baseline_annual: number
  retirement_baseline?: number
  notes?: string
}

export interface AssetBucket {
  type: AssetBucketType
  current_value: number
  notes?: string
}

export interface Liability {
  type: 'mortgage' | 'loan' | 'other'
  balance: number
  notes?: string
}

export interface Assumptions {
  real_return: number
  volatility: number
  inflation: number
  longevity_default: number
  sequence_stress_enabled: boolean
  notes: string
  firm_default_flag: boolean
}

export interface Scenario {
  id: string
  name: string
  type: ScenarioType
  overrides: Record<string, number | string | boolean>
}

export interface Plan {
  id: string
  household: Household
  goals: Goal[]
  income_streams: IncomeStream[]
  spending: Spending
  asset_buckets: AssetBucket[]
  liabilities?: Liability[]
  /** Annual contribution during working years, in today's dollars. */
  annual_savings: number
  assumptions: Assumptions
  scenarios: Scenario[]
  created_at: string
  updated_at: string
}

export interface FirmDefaults {
  assumptions: Assumptions
}
