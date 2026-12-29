import type { AllocationSettings, FeeTier, RiskModel } from '../types/plan'

export const RISK_MODELS: Record<
  RiskModel,
  { label: string; real_return: number; volatility: number; equity_share: number }
> = {
  conservative: {
    label: 'Conservative',
    real_return: 0.035,
    volatility: 0.07,
    equity_share: 0.3,
  },
  moderate: {
    label: 'Moderate',
    real_return: 0.045,
    volatility: 0.09,
    equity_share: 0.45,
  },
  balanced: {
    label: 'Balanced',
    real_return: 0.055,
    volatility: 0.12,
    equity_share: 0.6,
  },
  growth: {
    label: 'Growth',
    real_return: 0.065,
    volatility: 0.15,
    equity_share: 0.75,
  },
  aggressive: {
    label: 'Aggressive',
    real_return: 0.072,
    volatility: 0.18,
    equity_share: 0.9,
  },
}

export const DEFAULT_FEE_TIERS: FeeTier[] = [
  { up_to: 1_000_000, rate: 0.0125 },
  { up_to: 3_000_000, rate: 0.01 },
  { up_to: null, rate: 0.0075 },
]

export const DEFAULT_ALLOCATION: AllocationSettings = {
  risk_model: 'balanced',
  advisory_fee_tiers: DEFAULT_FEE_TIERS.map((tier) => ({ ...tier })),
}

export function advisoryFeeRate(aum: number, tiers: FeeTier[]): number {
  const value = Math.max(0, aum)
  if (value <= 0 || tiers.length === 0) return 0
  let remaining = value
  let charged = 0
  let previousCap = 0
  for (const tier of tiers) {
    const cap = tier.up_to ?? Number.POSITIVE_INFINITY
    const slice = Math.max(0, Math.min(remaining, cap - previousCap))
    charged += slice * Math.max(0, tier.rate)
    remaining -= slice
    previousCap = cap
    if (remaining <= 0) break
  }
  return charged / value
}

export function advisoryFeeAmount(aum: number, tiers: FeeTier[]): number {
  return Math.max(0, aum) * advisoryFeeRate(aum, tiers)
}
