import { DEFAULT_ALLOCATION } from './allocation'
import { DEFAULT_SCENARIOS } from './scenarios'
import {
  DEFAULT_CHARITABLE,
  DEFAULT_ESTATE,
  DEFAULT_ROTH,
  DEFAULT_STRESS,
  DEFAULT_TAX,
  DEFAULT_WITHDRAWALS,
} from '../engine/migrate'
import { bucketsFromAccounts, investableValue } from '../engine/balanceSheet'
import type { Assumptions, Goal, Member, Plan } from '../types/plan'

export const REAL_RETURN_EXPLANATION =
  'The real return is an illustrative planning assumption after inflation and advisory fees. It is not a forecast or a promised result. Year-to-year returns will vary, which is why the plan is shown as a range.'

export const ILLUSTRATIVE_ASSUMPTIONS_NOTE =
  'These figures are illustrative planning assumptions for conversation. They are not a forecast, a guarantee, or tax or legal advice. Values are in today\'s dollars. Spending is shown after tax unless the household is set to a before-tax view.'

export const FIRM_DEFAULT_ASSUMPTIONS: Assumptions = {
  real_return: 0.055,
  volatility: 0.12,
  inflation: 0.025,
  longevity_default: 95,
  sequence_stress_enabled: false,
  notes: 'Illustrative planning assumptions for a balanced portfolio, after an advisory fee.',
  firm_default_flag: true,
}

export const TARGET_FUNDED_SHARE = 0.9
export const SUPPORTED_SPENDING_BOUND = 10_000_000

function scenarioCopy() {
  return DEFAULT_SCENARIOS.map((scenario) => ({
    ...scenario,
    overrides: { ...scenario.overrides },
  }))
}

export function createSamplePlan(now = '2026-12-20T00:00:00.000Z'): Plan {
  const accounts = [
    {
      id: 'acct-hale-taxable',
      name: 'Joint brokerage',
      type: 'taxable' as const,
      owner: 'joint' as const,
      current_value: 420000,
      cost_basis: 294000,
    },
    {
      id: 'acct-hale-401k',
      name: '401(k) and IRA',
      type: 'traditional' as const,
      owner: 'primary' as const,
      current_value: 1280000,
    },
    {
      id: 'acct-hale-roth',
      name: 'Roth accounts',
      type: 'roth' as const,
      owner: 'joint' as const,
      current_value: 190000,
    },
  ]

  return {
    id: 'plan-hale',
    household: {
      id: 'hh-hale',
      primary_client_name: 'Jordan Hale',
      partner_name: 'Sam Hale',
      meeting_date: '2026-12-20',
      members: [
        {
          name: 'Jordan Hale',
          current_age: 58,
          retirement_age: 65,
          longevity_age: 95,
          birth_year: 1968,
          role: 'primary',
        },
        {
          name: 'Sam Hale',
          current_age: 56,
          retirement_age: 64,
          longevity_age: 95,
          birth_year: 1970,
          role: 'partner',
        },
      ],
    },
    goals: [
      {
        id: 'goal-retirement',
        type: 'retirement_spending',
        name: 'Keep the household running without a paycheck',
        priority: 'need',
        annual_amount: 140000,
        start_age: 65,
        notes: 'Retirement spending in today\'s dollars',
      },
      {
        id: 'goal-travel',
        type: 'custom',
        name: 'See the national parks while we are healthy',
        priority: 'want',
        annual_amount: 8000,
        start_age: 65,
        end_age: 75,
        notes: 'Ten years of extra travel spending',
      },
      {
        id: 'goal-legacy',
        type: 'legacy',
        name: 'Leave something for the kids',
        priority: 'wish',
        annual_amount: 250000,
        end_age: 97,
        notes: 'One-time amount at the end of the plan',
      },
    ],
    income_streams: [
      {
        id: 'income-salary-jordan',
        type: 'salary',
        owner: 'primary',
        annual_amount: 186000,
        start_age: 58,
        end_age: 64,
        inflation_adjusted: true,
        notes: 'Jordan salary',
      },
      {
        id: 'income-salary-sam',
        type: 'salary',
        owner: 'partner',
        annual_amount: 94000,
        start_age: 56,
        end_age: 63,
        inflation_adjusted: true,
        notes: 'Sam salary',
      },
      {
        id: 'income-ss-jordan',
        type: 'social_security',
        owner: 'primary',
        annual_amount: 38400,
        start_age: 67,
        inflation_adjusted: true,
        notes: 'Jordan Social Security at 67',
      },
      {
        id: 'income-ss-sam',
        type: 'social_security',
        owner: 'partner',
        annual_amount: 22800,
        start_age: 67,
        inflation_adjusted: true,
        notes: 'Sam Social Security at 67',
      },
    ],
    spending: {
      baseline_annual: 142000,
      retirement_baseline: 140000,
      survivor_spending_percent: 0.78,
    },
    accounts,
    asset_buckets: bucketsFromAccounts(accounts),
    real_estate: [
      {
        id: 're-hale-home',
        name: 'Family home',
        kind: 'primary_residence',
        owner: 'joint',
        market_value: 620000,
        cost_basis: 340000,
        annual_net_income: 0,
        appreciation_rate: 0.01,
        in_estate: true,
      },
    ],
    businesses: [],
    concentrated_positions: [],
    alternatives: [],
    insurance: [
      {
        id: 'ins-hale-term',
        name: 'Term life on Jordan',
        insured: 'primary',
        owner: 'joint',
        death_benefit: 500000,
        cash_value: 0,
        annual_premium: 1800,
      },
    ],
    liabilities: [
      {
        id: 'liab-hale-mortgage',
        type: 'mortgage',
        name: 'Home mortgage',
        balance: 210000,
        rate: 0.0375,
        annual_payment: 16800,
        payoff_age: 72,
      },
    ],
    annual_savings: 26000,
    assumptions: { ...FIRM_DEFAULT_ASSUMPTIONS },
    tax: { ...DEFAULT_TAX, filing_status: 'married_joint' },
    withdrawals: { ...DEFAULT_WITHDRAWALS },
    roth_conversion: { ...DEFAULT_ROTH, start_age: 65, end_age: 74 },
    estate: { ...DEFAULT_ESTATE, gift_recipients: 2 },
    charitable: { ...DEFAULT_CHARITABLE },
    allocation: {
      ...DEFAULT_ALLOCATION,
      advisory_fee_tiers: DEFAULT_ALLOCATION.advisory_fee_tiers.map((tier) => ({ ...tier })),
    },
    stress: { ...DEFAULT_STRESS },
    scenarios: scenarioCopy(),
    created_at: now,
    updated_at: now,
  }
}

export function createHnwSamplePlan(now = '2026-12-20T00:00:00.000Z'): Plan {
  const accounts = [
    {
      id: 'acct-voss-cash',
      name: 'Operating cash',
      type: 'cash' as const,
      owner: 'joint' as const,
      current_value: 450000,
    },
    {
      id: 'acct-voss-taxable',
      name: 'Revocable trust brokerage',
      type: 'taxable' as const,
      owner: 'trust' as const,
      current_value: 6200000,
      cost_basis: 3100000,
      notes: 'Held in the Voss revocable trust',
    },
    {
      id: 'acct-voss-ira-david',
      name: 'David 401(k) with employer stock',
      type: 'traditional' as const,
      owner: 'primary' as const,
      current_value: 2800000,
      employer_stock_basis: 420000,
      employer_stock_value: 1260000,
    },
    {
      id: 'acct-voss-ira-elena',
      name: 'Elena traditional IRA',
      type: 'traditional' as const,
      owner: 'spouse' as const,
      current_value: 900000,
    },
    {
      id: 'acct-voss-roth',
      name: 'Roth IRAs',
      type: 'roth' as const,
      owner: 'joint' as const,
      current_value: 750000,
    },
    {
      id: 'acct-voss-529',
      name: 'Grandchildren 529',
      type: '529' as const,
      owner: 'joint' as const,
      current_value: 180000,
    },
  ]

  return {
    id: 'plan-voss',
    household: {
      id: 'hh-voss',
      primary_client_name: 'David Voss',
      partner_name: 'Elena Voss',
      meeting_date: '2026-12-20',
      members: [
        {
          name: 'David Voss',
          current_age: 64,
          retirement_age: 66,
          longevity_age: 94,
          birth_year: 1962,
          role: 'primary',
        },
        {
          name: 'Elena Voss',
          current_age: 62,
          retirement_age: 64,
          longevity_age: 96,
          birth_year: 1964,
          role: 'partner',
        },
        {
          name: 'Maya Voss',
          current_age: 34,
          role: 'dependent',
        },
        {
          name: 'Jonah Voss',
          current_age: 31,
          role: 'dependent',
        },
      ],
    },
    goals: [
      {
        id: 'goal-voss-retirement',
        type: 'retirement_spending',
        name: 'Keep the New York life we have built',
        priority: 'need',
        annual_amount: 450000,
        start_age: 66,
        notes: 'After-tax household spending in today\'s dollars',
      },
      {
        id: 'goal-voss-family',
        type: 'custom',
        name: 'Help Maya and Jonah with a first home',
        priority: 'want',
        annual_amount: 250000,
        start_age: 66,
        end_age: 67,
      },
      {
        id: 'goal-voss-second-home',
        type: 'major_purchase',
        name: 'Buy a second home on the North Fork',
        priority: 'want',
        annual_amount: 450000,
        start_age: 68,
        end_age: 68,
      },
      {
        id: 'goal-voss-philanthropy',
        type: 'custom',
        name: 'Make a major gift to the food bank',
        priority: 'wish',
        annual_amount: 200000,
        start_age: 70,
        end_age: 70,
      },
      {
        id: 'goal-voss-legacy',
        type: 'legacy',
        name: 'Leave a durable inheritance for the children',
        priority: 'wish',
        annual_amount: 2000000,
        end_age: 98,
      },
    ],
    income_streams: [
      {
        id: 'income-voss-salary',
        type: 'salary',
        owner: 'primary',
        annual_amount: 420000,
        start_age: 64,
        end_age: 65,
        inflation_adjusted: true,
      },
      {
        id: 'income-voss-ss-david',
        type: 'social_security',
        owner: 'primary',
        annual_amount: 45600,
        start_age: 70,
        inflation_adjusted: true,
      },
      {
        id: 'income-voss-ss-elena',
        type: 'social_security',
        owner: 'partner',
        annual_amount: 38400,
        start_age: 67,
        inflation_adjusted: true,
      },
    ],
    spending: {
      baseline_annual: 480000,
      retirement_baseline: 450000,
      survivor_spending_percent: 0.72,
    },
    accounts,
    asset_buckets: bucketsFromAccounts(accounts),
    real_estate: [
      {
        id: 're-voss-home',
        name: 'Upper East Side residence',
        kind: 'primary_residence',
        owner: 'joint',
        market_value: 6800000,
        cost_basis: 3200000,
        annual_net_income: 0,
        appreciation_rate: 0.015,
        in_estate: true,
      },
      {
        id: 're-voss-rental',
        name: 'Brooklyn rental',
        kind: 'rental',
        owner: 'joint',
        market_value: 2400000,
        cost_basis: 1100000,
        annual_net_income: 78000,
        appreciation_rate: 0.02,
        in_estate: true,
      },
    ],
    businesses: [
      {
        id: 'biz-voss',
        name: 'Remaining interest in Voss Analytics',
        owner: 'primary',
        market_value: 3500000,
        cost_basis: 400000,
        annual_income: 180000,
        in_estate: true,
      },
    ],
    concentrated_positions: [
      {
        id: 'stock-voss',
        name: 'Voss Analytics founder shares',
        owner: 'primary',
        market_value: 5200000,
        cost_basis: 180000,
        diversify_years: 6,
        diversify_start_age: 64,
        in_estate: true,
      },
    ],
    alternatives: [
      {
        id: 'alt-voss-pe',
        name: 'Private equity partnership',
        owner: 'trust',
        nav: 1400000,
        unfunded_commitment: 400000,
        annual_capital_call: 100000,
        call_years_remaining: 4,
        annual_distribution: 90000,
        distribution_start_age: 68,
        in_estate: true,
      },
    ],
    insurance: [
      {
        id: 'ins-voss-ilit',
        name: 'Survivorship policy in the ILIT',
        insured: 'primary',
        owner: 'ilit',
        death_benefit: 8000000,
        cash_value: 0,
        annual_premium: 62000,
        notes: 'Owned by the irrevocable life insurance trust',
      },
    ],
    liabilities: [
      {
        id: 'liab-voss-mortgage',
        type: 'mortgage',
        name: 'Residence mortgage',
        balance: 1800000,
        rate: 0.041,
        annual_payment: 108000,
        payoff_age: 78,
      },
      {
        id: 'liab-voss-sbloc',
        type: 'sbloc',
        name: 'Securities-backed line',
        balance: 450000,
        rate: 0.062,
        annual_payment: 27900,
      },
    ],
    annual_savings: 80000,
    assumptions: {
      ...FIRM_DEFAULT_ASSUMPTIONS,
      real_return: 0.055,
      volatility: 0.13,
    },
    tax: {
      ...DEFAULT_TAX,
      filing_status: 'married_joint',
      state_preset: 'ny_nyc',
      state_ordinary_rate: 0.109,
      state_ltcg_rate: 0.109,
      display_basis: 'after_tax',
      itemize: true,
      mortgage_interest: 0,
      charitable_cash: 0,
      law_change: 'current',
    },
    withdrawals: { ...DEFAULT_WITHDRAWALS, strategy: 'conventional', bracket_fill_rate: 0.24 },
    roth_conversion: {
      enabled: true,
      start_age: 66,
      end_age: 74,
      target_bracket: 0.24,
    },
    estate: {
      ...DEFAULT_ESTATE,
      state_estate_tax: 'ny',
      annual_exclusion_gifts: 76000,
      gift_recipients: 2,
      charity_percent: 0.08,
      heir_ordinary_rate: 0.32,
    },
    charitable: {
      daf_annual: 40000,
      daf_appreciated_stock: true,
      qcd_annual: 50000,
      crt_enabled: false,
      crt_funding: 1000000,
      crt_payout_rate: 0.05,
      crt_term_years: 20,
    },
    allocation: {
      risk_model: 'balanced',
      advisory_fee_tiers: DEFAULT_ALLOCATION.advisory_fee_tiers.map((tier) => ({ ...tier })),
    },
    stress: {
      ltc_annual_cost: 180000,
      ltc_duration_years: 4,
      ltc_start_age: 86,
      early_death_age: 72,
    },
    scenarios: scenarioCopy(),
    created_at: now,
    updated_at: now,
  }
}

export function createBlankPlan(now = new Date().toISOString()): Plan {
  const sample = createSamplePlan(now)
  const accounts = [
    {
      id: 'acct-blank-taxable',
      name: 'Taxable brokerage',
      type: 'taxable' as const,
      owner: 'joint' as const,
      current_value: 150000,
      cost_basis: 120000,
    },
    {
      id: 'acct-blank-traditional',
      name: 'Traditional IRA or 401(k)',
      type: 'traditional' as const,
      owner: 'primary' as const,
      current_value: 650000,
    },
    {
      id: 'acct-blank-roth',
      name: 'Roth',
      type: 'roth' as const,
      owner: 'primary' as const,
      current_value: 80000,
    },
  ]
  return {
    ...sample,
    id: `plan-${Date.now()}`,
    household: {
      id: `hh-${Date.now()}`,
      primary_client_name: 'New household',
      meeting_date: now.slice(0, 10),
      members: [
        {
          name: 'New household',
          current_age: 55,
          retirement_age: 65,
          longevity_age: 95,
          role: 'primary',
        },
      ],
    },
    goals: [
      {
        id: 'goal-retirement',
        type: 'retirement_spending',
        name: 'Retirement lifestyle',
        priority: 'need',
        annual_amount: 100000,
        start_age: 65,
      },
    ],
    income_streams: [],
    spending: {
      baseline_annual: 110000,
      retirement_baseline: 100000,
      survivor_spending_percent: 0.8,
    },
    accounts,
    asset_buckets: bucketsFromAccounts(accounts),
    real_estate: [],
    insurance: [],
    liabilities: [],
    annual_savings: 24000,
    tax: { ...DEFAULT_TAX, filing_status: 'single' },
  }
}

export function portfolioValue(plan: Plan): number {
  return investableValue(plan)
}

export function primaryMember(plan: Plan) {
  return (
    plan.household.members.find((member) => member.role === 'primary') ??
    plan.household.members[0]
  )
}

export function partnerMember(plan: Plan): Member | undefined {
  return plan.household.members.find((member) => member.role === 'partner')
}

export function memberLongevity(member: Member, defaultLongevity: number): number {
  return Math.round(member.longevity_age ?? defaultLongevity)
}

export function ageOnPrimaryClock(
  primary: Member,
  member: Member,
  memberAge: number,
): number {
  return Math.round(primary.current_age + (memberAge - member.current_age))
}

export function householdHorizonAge(plan: Plan): number {
  const primary = primaryMember(plan)
  const defaultLongevity = plan.assumptions.longevity_default
  let horizon = primary.current_age + 1

  for (const member of plan.household.members) {
    if (member.role === 'dependent') continue
    const yearsLeft = Math.max(
      1,
      memberLongevity(member, defaultLongevity) - Math.round(member.current_age),
    )
    horizon = Math.max(horizon, Math.round(primary.current_age) + yearsLeft)
  }

  return horizon
}

export function householdSavingsEndAge(plan: Plan): number {
  const primary = primaryMember(plan)
  let endAge = Math.round(primary.retirement_age ?? 65)

  for (const member of plan.household.members) {
    if (member.role === 'dependent') continue
    const retirementAge = Math.round(member.retirement_age ?? 65)
    endAge = Math.max(endAge, ageOnPrimaryClock(primary, member, retirementAge))
  }

  return Math.max(endAge, Math.round(primary.current_age))
}

/** Primary-client age in the year after the first spouse reaches longevity. */
export function firstDeathPrimaryAge(plan: Plan): number | null {
  const partner = partnerMember(plan)
  if (!partner) return null
  const primary = primaryMember(plan)
  const defaultLongevity = plan.assumptions.longevity_default
  const primaryDeath = memberLongevity(primary, defaultLongevity)
  const partnerDeath = ageOnPrimaryClock(
    primary,
    partner,
    memberLongevity(partner, defaultLongevity),
  )
  return Math.min(primaryDeath, partnerDeath)
}

export function defaultCollegeTiming(currentAge: number): {
  start_age: number
  end_age: number
} {
  const start_age = Math.round(currentAge) + 6
  return { start_age, end_age: start_age + 3 }
}

export function createCollegeGoal(plan: Plan): Goal {
  const timing = defaultCollegeTiming(primaryMember(plan).current_age)
  return {
    id: `goal-college-${Date.now()}`,
    type: 'college',
    name: 'College',
    priority: 'want',
    annual_amount: 35000,
    start_age: timing.start_age,
    end_age: timing.end_age,
    notes: 'Four years of college costs in today\'s dollars',
  }
}

export function createPartnerMember(plan: Plan): Member {
  const primary = primaryMember(plan)
  return {
    name: plan.household.partner_name?.trim() || 'Partner',
    current_age: Math.max(30, Math.round(primary.current_age) - 2),
    retirement_age: 65,
    longevity_age: plan.assumptions.longevity_default,
    role: 'partner',
  }
}

export function retirementSpending(plan: Plan): number {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  return (
    goal?.annual_amount ??
    plan.spending.retirement_baseline ??
    plan.spending.baseline_annual
  )
}

export function assumptionsMatchFirmDefaults(assumptions: Assumptions): boolean {
  return (
    assumptions.real_return === FIRM_DEFAULT_ASSUMPTIONS.real_return &&
    assumptions.volatility === FIRM_DEFAULT_ASSUMPTIONS.volatility &&
    assumptions.inflation === FIRM_DEFAULT_ASSUMPTIONS.inflation &&
    assumptions.longevity_default === FIRM_DEFAULT_ASSUMPTIONS.longevity_default &&
    assumptions.sequence_stress_enabled === false
  )
}

export function householdLabel(plan: Plan): string {
  const partnerName = plan.household.partner_name?.trim()
  return partnerName
    ? `${plan.household.primary_client_name} and ${partnerName}`
    : plan.household.primary_client_name
}

export function retirementGoal(plan: Plan): Goal | undefined {
  return plan.goals.find((goal) => goal.type === 'retirement_spending')
}

export function meetingYear(plan: Plan): number {
  const raw = plan.household.meeting_date
  if (!raw) return 2026
  const year = Number(raw.slice(0, 4))
  return Number.isFinite(year) ? year : 2026
}
