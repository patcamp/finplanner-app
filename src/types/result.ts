import type { Assumptions, TaxBasis, WithdrawalStrategy } from './plan'
import type { EstateBreakdown } from '../engine/estate'
import type { NetWorthSummary } from '../engine/balanceSheet'

export interface TrajectoryPoint {
  year: number
  age: number
  portfolio_value: number
}

export interface ConfidenceBandPoint {
  year: number
  age: number
  p10: number
  p25: number
  p50: number
  p75: number
  p90: number
}

export type DriverImpact = 'high' | 'medium' | 'low'

export interface KeyDriver {
  id: string
  label: string
  value: string
  impact: DriverImpact
  explanation: string
}

export interface BehavioralDelta {
  scenario_name: string
  base_success_rate: number
  scenario_success_rate: number
  success_rate_delta: number
  base_supported_spending: number
  scenario_supported_spending: number
  supported_spending_delta: number
  summary: string
}

export interface CashFlowYear {
  year: number
  age: number
  partner_age?: number
  salary: number
  social_security: number
  pension: number
  other_income: number
  total_income: number
  living_spending: number
  goal_outflows: number
  savings: number
  portfolio_withdrawal: number
  portfolio_contribution: number
  ending_balance: number
  survivor: boolean
  federal_tax: number
  state_tax: number
  niit: number
  irmaa: number
  total_tax: number
  rmd: number
  qcd: number
  roth_conversion: number
  realized_gains: number
  agi: number
  taxable_income: number
  marginal_rate: number
  effective_rate: number
  bracket_headroom: number
  irmaa_tier: number
  amt: number
  filing_status: string
}

export interface SupportedSpendingResult {
  amount: number
  above_bound: boolean
  bound: number
  target_funded_share: number
  funded_share_at_amount: number
}

export interface StrategyComparisonRow {
  id: string
  name: string
  lifetime_taxes: number
  ending_after_tax_wealth: number
  funded_share: number
  irmaa_total: number
  after_tax_estate_to_heirs: number
}

export interface ResultSummary {
  primary_outcome: string
  success_range: string
  trajectory: TrajectoryPoint[]
  confidence_band: ConfidenceBandPoint[]
  key_drivers: KeyDriver[]
  behavioral_delta: BehavioralDelta | null
  assumption_snapshot: Assumptions
  cash_flow: CashFlowYear[]
  median_ending_value: number
  mean_ending_value: number
  deterministic_ending_value: number
  ending_range_low: number
  ending_range_high: number
  success_rate: number
  trials: number
  seed: number
  display_dollars: 'today'
  planning_horizon_age: number
  retirement_age: number
  goal_annual_spending: number
  supported_annual_spending: number
  supported_spending_above_bound: boolean
  supported_spending_bound: number
  tax_basis: TaxBasis
  net_worth: NetWorthSummary
  estate: EstateBreakdown
  lifetime_taxes: number
  median_lifetime_taxes: number
  median_path_ending: number
  median_irmaa: number
  median_heirs: number
  mean_lifetime_taxes: number
  withdrawal_strategy: WithdrawalStrategy
  withdrawal_comparison: StrategyComparisonRow[]
  roth_comparison: StrategyComparisonRow[]
  concentrated_hold_ending: number
  concentrated_diversify_ending: number
  engine_version: string
  tax_table_version: string
  planning_comparison: StrategyComparisonRow[]
  roth_five_year_warning: string | null
}
