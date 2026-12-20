import type { Assumptions } from './plan'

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
}

export interface SupportedSpendingResult {
  amount: number
  above_bound: boolean
  bound: number
  target_funded_share: number
  funded_share_at_amount: number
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
  tax_basis: 'before_tax'
}
