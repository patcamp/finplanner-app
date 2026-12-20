import type { AssetBucketType } from '../types/plan'

/**
 * Extension point for a later tax engine.
 * Phase 4 leaves withdrawals untaxed and returns the requested amount unchanged.
 */
export function netWithdrawalAfterTax(
  grossAmount: number,
  _bucketType: AssetBucketType,
): number {
  return grossAmount
}

/**
 * Extension point for tax on growth.
 * The current projection applies the plan's real return with no tax drag.
 */
export function afterTaxReturn(realReturn: number, _bucketType: AssetBucketType): number {
  return realReturn
}
