import type { AssetBucket } from '../types/plan'
import { netWithdrawalAfterTax } from './tax'

/** Projection still uses one portfolio total. Buckets stay visible for later tax work. */
export function sumBuckets(buckets: AssetBucket[]): number {
  return buckets.reduce((sum, bucket) => sum + Math.max(0, bucket.current_value), 0)
}

/**
 * Extension point for withdrawal sequencing.
 * Today the portfolio is a single summed balance, so a withdrawal reduces that total.
 * A later version can draw from taxable, tax-deferred, and tax-free buckets in order.
 */
export function withdrawFromPortfolio(
  portfolio: number,
  requestedAmount: number,
  buckets: AssetBucket[],
): number {
  if (requestedAmount <= 0) return portfolio

  const primaryType = buckets[0]?.type ?? 'taxable'
  const netNeeded = netWithdrawalAfterTax(requestedAmount, primaryType)
  return Math.max(0, portfolio - netNeeded)
}

/**
 * Placeholder sequencing helper. It records the current proportional mix
 * so a later tax-aware order can replace this without changing the trial loop.
 */
export function describeWithdrawalOrder(buckets: AssetBucket[]): AssetBucketTypeOrder {
  return buckets.map((bucket) => bucket.type)
}

type AssetBucketTypeOrder = Array<AssetBucket['type']>
