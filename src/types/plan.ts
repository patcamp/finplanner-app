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

export type BehavioralCase =
  | 'cash_after_drop'
  | 'retirement_downturn'
  | 'crash_2008'
  | 'inflation_1970s'
  | 'long_term_care'
  | 'early_death_primary'
  | 'early_death_spouse'
  | 'concentrated_drawdown'

export type AccountOwner = 'primary' | 'spouse' | 'joint' | 'trust'

export type AccountType =
  | 'taxable'
  | 'traditional'
  | 'roth'
  | 'hsa'
  | '529'
  | 'cash'

export type RealEstateKind = 'primary_residence' | 'rental'

export type LiabilityKind = 'mortgage' | 'heloc' | 'sbloc' | 'loan' | 'other'

export type InsuranceOwner = AccountOwner | 'ilit'

export type FilingStatus = 'married_joint' | 'single' | 'qualifying_surviving_spouse'

export type StateTaxPreset =
  | 'none'
  | 'ny_nyc'
  | 'ny'
  | 'nj'
  | 'ct'
  | 'ca'
  | 'ma'
  | 'fl'
  | 'tx'
  | 'custom'

export type TaxBasis = 'after_tax' | 'before_tax'

export type WithdrawalStrategy = 'conventional' | 'proportional' | 'bracket_fill'

export type RiskModel =
  | 'conservative'
  | 'moderate'
  | 'balanced'
  | 'growth'
  | 'aggressive'

export type EstateTaxState = 'none' | 'ny' | 'custom'

export interface Member {
  name: string
  current_age: number
  retirement_age?: number
  longevity_age?: number
  birth_year?: number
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

export interface Account {
  id: string
  name: string
  type: AccountType
  owner: AccountOwner
  current_value: number
  cost_basis?: number
  /** Employer-stock basis inside a 401(k), used when net unrealized appreciation is elected. */
  employer_stock_basis?: number
  /** Market value of that employer stock. NUA uses this value and does not invent one. */
  employer_stock_value?: number
  notes?: string
}

export interface RealEstateHolding {
  id: string
  name: string
  kind: RealEstateKind
  owner: AccountOwner
  market_value: number
  cost_basis: number
  annual_net_income: number
  appreciation_rate: number
  in_estate: boolean
  notes?: string
}

export interface BusinessInterest {
  id: string
  name: string
  owner: AccountOwner
  market_value: number
  cost_basis: number
  annual_income: number
  in_estate: boolean
  notes?: string
}

export interface ConcentratedPosition {
  id: string
  name: string
  owner: AccountOwner
  market_value: number
  cost_basis: number
  diversify_years: number
  diversify_start_age: number
  in_estate: boolean
  notes?: string
}

export interface AlternativeInvestment {
  id: string
  name: string
  owner: AccountOwner
  nav: number
  unfunded_commitment: number
  annual_capital_call: number
  call_years_remaining: number
  annual_distribution: number
  distribution_start_age: number
  in_estate: boolean
  notes?: string
}

export interface LifeInsurancePolicy {
  id: string
  name: string
  insured: 'primary' | 'spouse'
  owner: InsuranceOwner
  death_benefit: number
  cash_value: number
  annual_premium: number
  notes?: string
}

export interface Liability {
  id?: string
  type: LiabilityKind | 'mortgage' | 'loan' | 'other'
  name?: string
  balance: number
  rate?: number
  annual_payment?: number
  payoff_age?: number
  notes?: string
}

export interface TaxSettings {
  filing_status: FilingStatus
  state_preset: StateTaxPreset
  state_ordinary_rate: number
  state_ltcg_rate: number
  display_basis: TaxBasis
  /** State used after retirement if the household changes residency. */
  retirement_state?: StateTaxPreset
  itemize: boolean
  mortgage_interest: number
  charitable_cash: number
  law_change: 'current' | 'salt_reverts_2030' | 'top_rate_396'
  tax_loss_harvest: boolean
  asset_location: boolean
  nua_election: boolean
}

export interface WithdrawalSettings {
  strategy: WithdrawalStrategy
  bracket_fill_rate: number
}

export interface RothConversionPlan {
  enabled: boolean
  start_age: number
  end_age: number
  target_bracket: number
}

export interface EstateSettings {
  federal_exemption_per_person: number
  exemption_indexed: boolean
  portability: boolean
  state_estate_tax: EstateTaxState
  state_exemption: number
  state_rate: number
  annual_exclusion_gifts: number
  gift_recipients: number
  lifetime_gifts_used: number
  charity_percent: number
  heir_ordinary_rate: number
}

export interface CharitablePlan {
  daf_annual: number
  daf_appreciated_stock: boolean
  qcd_annual: number
  crt_enabled: boolean
  crt_funding: number
  crt_payout_rate: number
  crt_term_years: number
}

export interface FeeTier {
  up_to: number | null
  rate: number
}

export interface AllocationSettings {
  risk_model: RiskModel
  advisory_fee_tiers: FeeTier[]
}

export interface StressSettings {
  ltc_annual_cost: number
  ltc_duration_years: number
  ltc_start_age: number
  early_death_age: number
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
  opening_drawdown?: number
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
  retirement_state?: 'fl' | 'tx' | 'ny_nyc'
  purchase_amount?: number
  purchase_age?: number
  opening_drawdown?: number
  roth_conversion_enabled?: boolean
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
  accounts: Account[]
  real_estate: RealEstateHolding[]
  businesses: BusinessInterest[]
  concentrated_positions: ConcentratedPosition[]
  alternatives: AlternativeInvestment[]
  insurance: LifeInsurancePolicy[]
  liabilities?: Liability[]
  annual_savings: number
  assumptions: Assumptions
  tax: TaxSettings
  withdrawals: WithdrawalSettings
  roth_conversion: RothConversionPlan
  estate: EstateSettings
  charitable: CharitablePlan
  allocation: AllocationSettings
  stress: StressSettings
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
  version: 2 | 3
  clients: ClientRecord[]
  activeClientId: string | null
}
