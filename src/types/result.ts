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

export interface ResultSummary {
  primary_outcome: string
  success_range: string
  trajectory: TrajectoryPoint[]
  confidence_band: ConfidenceBandPoint[]
  key_drivers: KeyDriver[]
  behavioral_delta: null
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
}
