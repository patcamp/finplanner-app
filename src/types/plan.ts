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

export type BehavioralCase = 'cash_after_drop' | 'retirement_downturn'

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
  start_year?: number
  end_year?: number
  notes?: string
}

export interface IncomeStream {
  id: string
  type: IncomeType
  owner?: string
  annual_amount: number
  start_age: number
  end_age?: number
  inflation_adjusted: boolean
  notes?: string
}

export interface Spending {
  baseline_annual: number
  retirement_baseline?: number
  /** Share of household spending that continues after the first death. */
  survivor_spending_percent: number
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
  sequence_stress_years?: number
  sequence_stress_drawdown?: number
  sequence_stress_return?: number
  sequence_stress_start?: 'plan_start' | 'retirement'
  behavioral_case?: BehavioralCase
  notes: string
  firm_default_flag: boolean
}

/** Sparse scenario changes. Only the fields that differ from the base plan are stored. */
export interface ScenarioOverrides {
  spending_delta?: number
  retirement_spending?: number
  retirement_age?: number
  retirement_age_delta?: number
  annual_savings?: number
  savings_delta?: number
  real_return?: number
  volatility?: number
  inflation?: number
  longevity_default?: number
  social_security_claim_age?: number
  sequence_stress_years?: number
  sequence_stress_drawdown?: number
  sequence_stress_return?: number
  behavioral_case?: BehavioralCase
}

export interface Scenario {
  id: string
  name: string
  type: ScenarioType
  overrides: ScenarioOverrides
}

export interface Plan {
  id: string
  household: Household
  goals: Goal[]
  income_streams: IncomeStream[]
  spending: Spending
  asset_buckets: AssetBucket[]
  liabilities?: Liability[]
  annual_savings: number
  assumptions: Assumptions
  scenarios: Scenario[]
  created_at: string
  updated_at: string
}

export interface FirmDefaults {
  assumptions: Assumptions
}

export interface ClientRecord {
  id: string
  plan: Plan
}

export interface ClientBook {
  version: 2
  clients: ClientRecord[]
  activeClientId: string | null
}
