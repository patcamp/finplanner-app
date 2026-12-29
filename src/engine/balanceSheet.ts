import type { Account, AssetBucket, Plan } from '../types/plan'

export interface NetWorthSummary {
  liquid: number
  illiquid: number
  liabilities: number
  netWorth: number
  insideEstate: number
  outsideEstate: number
  investable: number
}

export function accountsFromBuckets(buckets: AssetBucket[]): Account[] {
  return buckets.map((bucket, index) => {
    const type =
      bucket.type === 'tax_deferred'
        ? 'traditional'
        : bucket.type === 'tax_free'
          ? 'roth'
          : bucket.type === 'other'
            ? 'cash'
            : 'taxable'
    return {
      id: `acct-migrated-${index}`,
      name:
        type === 'traditional'
          ? 'Tax-deferred accounts'
          : type === 'roth'
            ? 'Roth accounts'
            : type === 'cash'
              ? 'Cash'
              : 'Taxable brokerage',
      type,
      owner: 'joint',
      current_value: Math.max(0, bucket.current_value),
      cost_basis: type === 'taxable' ? Math.max(0, bucket.current_value) * 0.7 : undefined,
      notes: bucket.notes,
    }
  })
}

export function bucketsFromAccounts(accounts: Account[]): AssetBucket[] {
  const totals = {
    taxable: 0,
    tax_deferred: 0,
    tax_free: 0,
    other: 0,
  }
  for (const account of accounts) {
    if (account.type === 'traditional') totals.tax_deferred += account.current_value
    else if (account.type === 'roth' || account.type === 'hsa') totals.tax_free += account.current_value
    else if (account.type === 'cash' || account.type === '529') totals.other += account.current_value
    else totals.taxable += account.current_value
  }
  return [
    { type: 'taxable', current_value: totals.taxable },
    { type: 'tax_deferred', current_value: totals.tax_deferred },
    { type: 'tax_free', current_value: totals.tax_free },
    { type: 'other', current_value: totals.other },
  ]
}

export function investableValue(plan: Plan): number {
  const accounts = (plan.accounts ?? []).reduce(
    (sum, account) => sum + Math.max(0, account.current_value),
    0,
  )
  const concentrated = (plan.concentrated_positions ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.market_value),
    0,
  )
  const alternatives = (plan.alternatives ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.nav),
    0,
  )
  if (accounts + concentrated + alternatives > 0) {
    return accounts + concentrated + alternatives
  }
  return (plan.asset_buckets ?? []).reduce((sum, bucket) => sum + Math.max(0, bucket.current_value), 0)
}

export function liabilityTotal(plan: Plan): number {
  return (plan.liabilities ?? []).reduce((sum, item) => sum + Math.max(0, item.balance), 0)
}

export function netWorthSummary(plan: Plan): NetWorthSummary {
  const accountLiquid = (plan.accounts ?? []).reduce(
    (sum, account) => sum + Math.max(0, account.current_value),
    0,
  )
  const concentrated = (plan.concentrated_positions ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.market_value),
    0,
  )
  const cashValue = (plan.insurance ?? []).reduce(
    (sum, policy) => sum + Math.max(0, policy.cash_value),
    0,
  )
  const liquid = accountLiquid + concentrated + cashValue
  const realEstate = (plan.real_estate ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.market_value),
    0,
  )
  const businesses = (plan.businesses ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.market_value),
    0,
  )
  const alternatives = (plan.alternatives ?? []).reduce(
    (sum, item) => sum + Math.max(0, item.nav),
    0,
  )
  const illiquid = realEstate + businesses + alternatives
  const liabilities = liabilityTotal(plan)
  const netWorth = liquid + illiquid - liabilities

  let outsideEstate = 0
  for (const policy of plan.insurance ?? []) {
    if (policy.owner === 'ilit') outsideEstate += Math.max(0, policy.death_benefit)
  }
  for (const item of plan.real_estate ?? []) {
    if (!item.in_estate) outsideEstate += Math.max(0, item.market_value)
  }
  for (const item of plan.businesses ?? []) {
    if (!item.in_estate) outsideEstate += Math.max(0, item.market_value)
  }
  for (const item of plan.concentrated_positions ?? []) {
    if (!item.in_estate) outsideEstate += Math.max(0, item.market_value)
  }
  for (const item of plan.alternatives ?? []) {
    if (!item.in_estate) outsideEstate += Math.max(0, item.nav)
  }
  for (const account of plan.accounts ?? []) {
    if (account.owner === 'trust') {
      // Revocable trusts stay inside the estate; only irrevocable vehicles are marked outside.
    }
  }

  const insideEstate = Math.max(0, netWorth - outsideEstate)
  return {
    liquid,
    illiquid,
    liabilities,
    netWorth,
    insideEstate,
    outsideEstate,
    investable: investableValue(plan),
  }
}
