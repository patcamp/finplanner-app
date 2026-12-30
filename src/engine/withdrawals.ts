import type { Account, AssetBucket, Plan, WithdrawalStrategy } from '../types/plan'

export interface SleeveBalances {
  cash: number
  taxable: number
  taxableBasis: number
  traditional: number
  roth: number
  rothUnseasoned?: number
  hsa: number
  college: number
  concentrated: number
  concentratedBasis: number
  alternatives: number
}

export interface WithdrawalResult {
  sleeves: SleeveBalances
  cashTaken: number
  taxableTaken: number
  traditionalTaken: number
  rothTaken: number
  hsaTaken: number
  collegeTaken: number
  realizedGains: number
  unmet: number
}

export function sumBuckets(buckets: AssetBucket[]): number {
  return buckets.reduce((sum, bucket) => sum + Math.max(0, bucket.current_value), 0)
}

export function emptySleeves(): SleeveBalances {
  return {
    cash: 0,
    taxable: 0,
    taxableBasis: 0,
    traditional: 0,
    roth: 0,
    rothUnseasoned: 0,
    hsa: 0,
    college: 0,
    concentrated: 0,
    concentratedBasis: 0,
    alternatives: 0,
  }
}

export function sleevesFromPlan(plan: Plan): SleeveBalances {
  const sleeves = emptySleeves()
  const accounts: Account[] =
    plan.accounts && plan.accounts.length > 0
      ? plan.accounts
      : (plan.asset_buckets ?? []).map((bucket, index) => ({
          id: `fallback-${index}`,
          name: bucket.type,
          type:
            bucket.type === 'tax_deferred'
              ? 'traditional'
              : bucket.type === 'tax_free'
                ? 'roth'
                : bucket.type === 'other'
                  ? 'cash'
                  : 'taxable',
          owner: 'joint' as const,
          current_value: bucket.current_value,
          cost_basis: bucket.type === 'taxable' ? bucket.current_value * 0.7 : undefined,
        }))

  for (const account of accounts) {
    const value = Math.max(0, account.current_value)
    if (account.type === 'cash') sleeves.cash += value
    else if (account.type === 'taxable') {
      sleeves.taxable += value
      sleeves.taxableBasis += Math.max(0, account.cost_basis ?? value * 0.7)
    } else if (account.type === 'traditional') sleeves.traditional += value
    else if (account.type === 'roth') sleeves.roth += value
    else if (account.type === 'hsa') sleeves.hsa += value
    else if (account.type === '529') sleeves.college += value
  }

  for (const position of plan.concentrated_positions ?? []) {
    sleeves.concentrated += Math.max(0, position.market_value)
    sleeves.concentratedBasis += Math.max(0, position.cost_basis)
  }
  for (const fund of plan.alternatives ?? []) {
    sleeves.alternatives += Math.max(0, fund.nav)
  }
  return sleeves
}

export function sleeveTotal(sleeves: SleeveBalances): number {
  return (
    sleeves.cash +
    sleeves.taxable +
    sleeves.traditional +
    sleeves.roth +
    sleeves.hsa +
    sleeves.college +
    sleeves.concentrated +
    sleeves.alternatives
  )
}

function takeFrom(
  available: number,
  need: number,
): { taken: number; left: number; remainingNeed: number } {
  const taken = Math.min(Math.max(0, available), Math.max(0, need))
  return { taken, left: available - taken, remainingNeed: need - taken }
}

function realizeTaxable(
  sleeves: SleeveBalances,
  amount: number,
): { taken: number; gains: number } {
  const taken = Math.min(sleeves.taxable, Math.max(0, amount))
  if (taken <= 0 || sleeves.taxable <= 0) return { taken: 0, gains: 0 }
  const basisRatio = Math.min(1, sleeves.taxableBasis / sleeves.taxable)
  const basisReleased = taken * basisRatio
  const gains = Math.max(0, taken - basisReleased)
  sleeves.taxable -= taken
  sleeves.taxableBasis = Math.max(0, sleeves.taxableBasis - basisReleased)
  return { taken, gains }
}

function conventionalWithdraw(sleeves: SleeveBalances, need: number): WithdrawalResult {
  const result: WithdrawalResult = {
    sleeves,
    cashTaken: 0,
    taxableTaken: 0,
    traditionalTaken: 0,
    rothTaken: 0,
    hsaTaken: 0,
    collegeTaken: 0,
    realizedGains: 0,
    unmet: need,
  }
  let remaining = Math.max(0, need)

  const cash = takeFrom(sleeves.cash, remaining)
  sleeves.cash = cash.left
  result.cashTaken = cash.taken
  remaining = cash.remainingNeed

  const taxable = realizeTaxable(sleeves, remaining)
  result.taxableTaken = taxable.taken
  result.realizedGains += taxable.gains
  remaining -= taxable.taken

  const traditional = takeFrom(sleeves.traditional, remaining)
  sleeves.traditional = traditional.left
  result.traditionalTaken = traditional.taken
  remaining = traditional.remainingNeed

  const roth = takeFrom(sleeves.roth, remaining)
  sleeves.roth = roth.left
  result.rothTaken = roth.taken
  remaining = roth.remainingNeed

  const hsa = takeFrom(sleeves.hsa, remaining)
  sleeves.hsa = hsa.left
  result.hsaTaken = hsa.taken
  remaining = hsa.remainingNeed

  result.unmet = remaining
  return result
}

function proportionalWithdraw(sleeves: SleeveBalances, need: number): WithdrawalResult {
  const pool =
    sleeves.cash + sleeves.taxable + sleeves.traditional + sleeves.roth + sleeves.hsa
  const take = Math.min(pool, Math.max(0, need))
  if (take <= 0 || pool <= 0) {
    return {
      sleeves,
      cashTaken: 0,
      taxableTaken: 0,
      traditionalTaken: 0,
      rothTaken: 0,
      hsaTaken: 0,
      collegeTaken: 0,
      realizedGains: 0,
      unmet: Math.max(0, need),
    }
  }
  const share = take / pool
  const cashTaken = sleeves.cash * share
  sleeves.cash -= cashTaken
  const taxable = realizeTaxable(sleeves, sleeves.taxable * share)
  const traditionalTaken = sleeves.traditional * share
  sleeves.traditional -= traditionalTaken
  const rothTaken = sleeves.roth * share
  sleeves.roth -= rothTaken
  const hsaTaken = sleeves.hsa * share
  sleeves.hsa -= hsaTaken
  const taken = cashTaken + taxable.taken + traditionalTaken + rothTaken + hsaTaken
  return {
    sleeves,
    cashTaken,
    taxableTaken: taxable.taken,
    traditionalTaken,
    rothTaken,
    hsaTaken,
    collegeTaken: 0,
    realizedGains: taxable.gains,
    unmet: Math.max(0, need - taken),
  }
}

function bracketFillWithdraw(
  sleeves: SleeveBalances,
  need: number,
  ordinaryRoom: number,
): WithdrawalResult {
  const result: WithdrawalResult = {
    sleeves,
    cashTaken: 0,
    taxableTaken: 0,
    traditionalTaken: 0,
    rothTaken: 0,
    hsaTaken: 0,
    collegeTaken: 0,
    realizedGains: 0,
    unmet: need,
  }
  let remaining = Math.max(0, need)

  const cash = takeFrom(sleeves.cash, remaining)
  sleeves.cash = cash.left
  result.cashTaken = cash.taken
  remaining = cash.remainingNeed

  // Use traditional dollars while the chosen ordinary bracket still has room.
  const fill = takeFrom(sleeves.traditional, Math.min(remaining, Math.max(0, ordinaryRoom)))
  sleeves.traditional = fill.left
  result.traditionalTaken = fill.taken
  remaining -= fill.taken

  const taxable = realizeTaxable(sleeves, remaining)
  result.taxableTaken = taxable.taken
  result.realizedGains += taxable.gains
  remaining -= taxable.taken

  const traditional = takeFrom(sleeves.traditional, remaining)
  sleeves.traditional = traditional.left
  result.traditionalTaken += traditional.taken
  remaining = traditional.remainingNeed

  const roth = takeFrom(sleeves.roth, remaining)
  sleeves.roth = roth.left
  result.rothTaken = roth.taken
  remaining = roth.remainingNeed

  const hsa = takeFrom(sleeves.hsa, remaining)
  sleeves.hsa = hsa.left
  result.hsaTaken = hsa.taken
  remaining = hsa.remainingNeed

  result.unmet = remaining
  return result
}

export function withdrawFromSleeves(
  sleeves: SleeveBalances,
  need: number,
  strategy: WithdrawalStrategy,
  ordinaryRoom = 0,
): WithdrawalResult {
  const next = { ...sleeves }
  if (strategy === 'proportional') return proportionalWithdraw(next, need)
  if (strategy === 'bracket_fill') return bracketFillWithdraw(next, need, ordinaryRoom)
  return conventionalWithdraw(next, need)
}

export function withdrawFromPortfolio(
  portfolio: number,
  requestedAmount: number,
  _buckets: AssetBucket[],
): number {
  if (requestedAmount <= 0) return portfolio
  return Math.max(0, portfolio - requestedAmount)
}

export function describeWithdrawalOrder(buckets: AssetBucket[]): Array<AssetBucket['type']> {
  return buckets.map((bucket) => bucket.type)
}
