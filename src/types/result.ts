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
  base_range_low: number
  base_range_high: number
  scenario_range_low: number
  scenario_range_high: number
  median_ending_delta: number
  success_rate_delta: number
  summary: string
}

export interface ResultSummary {
  primary_outcome: string
  success_range: string
  trajectory: TrajectoryPoint[]
  confidence_band: ConfidenceBandPoint[]
  key_drivers: KeyDriver[]
  behavioral_delta: BehavioralDelta | null
  assumption_snapshot: Assumptions
  median_ending_value: number
  mean_ending_value: number
  deterministic_ending_value: number
  ending_range_low: number
  ending_range_high: number
  success_rate: number
  trials: number
  seed: number
  display_dollars: 'today'
  /** Primary-client age at the end of the household horizon. */
  planning_horizon_age: number
  /** Straight-line retirement spending the plan can support, today's dollars. */
  supported_annual_spending: number
  tax_basis: 'before_tax'
}
