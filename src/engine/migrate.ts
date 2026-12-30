import { DEFAULT_ALLOCATION } from '../data/allocation'
import {
  FEDERAL_ESTATE_EXEMPTION_2026,
  GIFT_ANNUAL_EXCLUSION_2026,
  NY_ESTATE_EXEMPTION_2026,
  NY_NYC_LTCG_RATE,
  NY_NYC_ORDINARY_RATE,
} from '../data/taxTables'
import type {
  Account,
  AllocationSettings,
  CharitablePlan,
  EstateSettings,
  Liability,
  Plan,
  RothConversionPlan,
  StressSettings,
  TaxSettings,
  WithdrawalSettings,
} from '../types/plan'
import { accountsFromBuckets, bucketsFromAccounts } from './balanceSheet'

export const DEFAULT_TAX: TaxSettings = {
  filing_status: 'married_joint',
  state_preset: 'none',
  state_ordinary_rate: 0,
  state_ltcg_rate: 0,
  display_basis: 'after_tax',
  itemize: false,
  mortgage_interest: 0,
  charitable_cash: 0,
  law_change: 'current',
  tax_loss_harvest: false,
  asset_location: false,
  nua_election: false,
}

export const DEFAULT_WITHDRAWALS: WithdrawalSettings = {
  strategy: 'conventional',
  bracket_fill_rate: 0.24,
}

export const DEFAULT_ROTH: RothConversionPlan = {
  enabled: false,
  start_age: 65,
  end_age: 72,
  target_bracket: 0.24,
}

export const DEFAULT_ESTATE: EstateSettings = {
  federal_exemption_per_person: FEDERAL_ESTATE_EXEMPTION_2026,
  exemption_indexed: true,
  portability: true,
  state_estate_tax: 'none',
  state_exemption: NY_ESTATE_EXEMPTION_2026,
  state_rate: 0.16,
  annual_exclusion_gifts: 0,
  gift_recipients: 2,
  lifetime_gifts_used: 0,
  charity_percent: 0,
  heir_ordinary_rate: 0.24,
}

export const DEFAULT_CHARITABLE: CharitablePlan = {
  daf_annual: 0,
  daf_appreciated_stock: false,
  qcd_annual: 0,
  crt_enabled: false,
  crt_funding: 0,
  crt_payout_rate: 0.05,
  crt_term_years: 20,
}

export const DEFAULT_STRESS: StressSettings = {
  ltc_annual_cost: 120_000,
  ltc_duration_years: 3,
  ltc_start_age: 85,
  early_death_age: 72,
}

function migrateLiability(item: Liability, index: number): Liability {
  const type =
    item.type === 'heloc' || item.type === 'sbloc' || item.type === 'mortgage' || item.type === 'loan'
      ? item.type
      : 'other'
  return {
    id: item.id ?? `liability-${index}`,
    type,
    name: item.name ?? (type === 'mortgage' ? 'Mortgage' : 'Liability'),
    balance: Math.max(0, item.balance ?? 0),
    rate: item.rate ?? 0.05,
    annual_payment: item.annual_payment,
    payoff_age: item.payoff_age,
    notes: item.notes,
  }
}

function ensureAccounts(plan: Plan): Account[] {
  if (Array.isArray(plan.accounts) && plan.accounts.length > 0) {
    return plan.accounts.map((account, index) => ({
      id: account.id || `acct-${index}`,
      name: account.name || 'Account',
      type: account.type,
      owner: account.owner ?? 'joint',
      current_value: Math.max(0, account.current_value ?? 0),
      cost_basis: account.cost_basis,
      employer_stock_basis: account.employer_stock_basis,
      employer_stock_value: account.employer_stock_value,
      notes: account.notes,
    }))
  }
  return accountsFromBuckets(plan.asset_buckets ?? [])
}

export function migratePlanShape(plan: Plan): Plan {
  const accounts = ensureAccounts(plan)
  const allocation: AllocationSettings = {
    ...DEFAULT_ALLOCATION,
    ...plan.allocation,
    advisory_fee_tiers:
      plan.allocation?.advisory_fee_tiers?.length
        ? plan.allocation.advisory_fee_tiers.map((tier) => ({ ...tier }))
        : DEFAULT_ALLOCATION.advisory_fee_tiers.map((tier) => ({ ...tier })),
  }

  return {
    ...plan,
    accounts,
    asset_buckets: bucketsFromAccounts(accounts),
    real_estate: Array.isArray(plan.real_estate) ? plan.real_estate.map((item) => ({ ...item })) : [],
    businesses: Array.isArray(plan.businesses) ? plan.businesses.map((item) => ({ ...item })) : [],
    concentrated_positions: Array.isArray(plan.concentrated_positions)
      ? plan.concentrated_positions.map((item) => ({ ...item }))
      : [],
    alternatives: Array.isArray(plan.alternatives)
      ? plan.alternatives.map((item) => ({ ...item }))
      : [],
    insurance: Array.isArray(plan.insurance) ? plan.insurance.map((item) => ({ ...item })) : [],
    liabilities: Array.isArray(plan.liabilities)
      ? plan.liabilities.map((item, index) => migrateLiability(item, index))
      : [],
    tax: { ...DEFAULT_TAX, ...plan.tax },
    withdrawals: { ...DEFAULT_WITHDRAWALS, ...plan.withdrawals },
    roth_conversion: { ...DEFAULT_ROTH, ...plan.roth_conversion },
    estate: {
      ...DEFAULT_ESTATE,
      ...plan.estate,
      annual_exclusion_gifts: plan.estate?.annual_exclusion_gifts ?? 0,
    },
    charitable: { ...DEFAULT_CHARITABLE, ...plan.charitable },
    allocation,
    stress: { ...DEFAULT_STRESS, ...plan.stress },
  }
}

export function nyTaxPreset(): Pick<TaxSettings, 'state_preset' | 'state_ordinary_rate' | 'state_ltcg_rate'> {
  return {
    state_preset: 'ny_nyc',
    state_ordinary_rate: NY_NYC_ORDINARY_RATE,
    state_ltcg_rate: NY_NYC_LTCG_RATE,
  }
}

export { GIFT_ANNUAL_EXCLUSION_2026 }
