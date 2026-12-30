import {
  firstDeathPrimaryAge,
  householdHorizonAge,
  householdSavingsEndAge,
  partnerMember,
  primaryMember,
  retirementSpending,
} from '../data/defaults'
import type { Goal, IncomeStream, Plan } from '../types/plan'
import type { CashFlowYear } from '../types/result'

export interface CashFlowContext {
  plan: Plan
  currentAge: number
  retirementAge: number
  savingsUntilAge: number
  longevityAge: number
  annualSavings: number
  inflation: number
}

function meetingYear(plan: Plan): number {
  const raw = plan.household.meeting_date
  if (!raw) return new Date().getFullYear()
  const year = Number(raw.slice(0, 4))
  return Number.isFinite(year) ? year : new Date().getFullYear()
}

export function resolveGoalAges(
  plan: Plan,
  goal: Goal,
): { start: number; end: number | undefined } {
  const currentAge = Math.round(primaryMember(plan).current_age)
  const year = meetingYear(plan)
  const start =
    goal.start_age ??
    (goal.start_year != null ? currentAge + (goal.start_year - year) : 0)
  const end =
    goal.end_age ??
    (goal.end_year != null ? currentAge + (goal.end_year - year) : undefined)
  return { start, end }
}

function goalActive(plan: Plan, goal: Goal, age: number, longevityAge: number): boolean {
  const { start, end } = resolveGoalAges(plan, goal)
  return age >= start && age <= (end ?? longevityAge)
}

export function survivorFactor(plan: Plan, age: number): number {
  const deathAge = firstDeathPrimaryAge(plan)
  if (deathAge == null) return 1
  if (age <= deathAge) return 1
  const percent = plan.spending.survivor_spending_percent
  if (!Number.isFinite(percent)) return 1
  return Math.min(1, Math.max(0, percent))
}

export function livingSpending(plan: Plan, age: number, retirementAge: number): number {
  const base =
    age >= retirementAge
      ? retirementSpending(plan)
      : Math.max(0, plan.spending.baseline_annual)
  return base * survivorFactor(plan, age)
}

/**
 * Extra goal withdrawals in today's dollars, excluding the retirement lifestyle goal.
 * A legacy goal is treated as a one-time amount in its end year.
 */
export function extraGoalWithdrawals(plan: Plan, age: number, longevityAge: number): number {
  let total = 0

  for (const goal of plan.goals) {
    if (goal.type === 'retirement_spending') continue
    if (goal.type === 'legacy') {
      const { start, end } = resolveGoalAges(plan, goal)
      const legacyAge = end ?? start ?? longevityAge
      if (age === legacyAge) total += Math.max(0, goal.annual_amount)
      continue
    }
    if (goalActive(plan, goal, age, longevityAge)) {
      total += Math.max(0, goal.annual_amount)
    }
  }

  return total
}

export function goalWithdrawals(plan: Plan, age: number, longevityAge: number): number {
  const retirementGoal = plan.goals.find((goal) => goal.type === 'retirement_spending')
  const retirementAge = primaryMember(plan).retirement_age ?? 65
  let total = extraGoalWithdrawals(plan, age, longevityAge)

  if (retirementGoal) {
    if (goalActive(plan, retirementGoal, age, longevityAge)) {
      total += Math.max(0, retirementGoal.annual_amount) * survivorFactor(plan, age)
    }
  } else if (age >= retirementAge && age <= longevityAge) {
    total += livingSpending(plan, age, retirementAge)
  }

  return total
}

function ownerMember(plan: Plan, stream: IncomeStream) {
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  if (stream.owner === 'partner') return partner ?? primary
  if (stream.owner && stream.owner !== 'primary') {
    return plan.household.members.find((member) => member.name === stream.owner) ?? primary
  }
  return primary
}

function ownerAgeForStream(plan: Plan, stream: IncomeStream, primaryAge: number): number {
  const primary = primaryMember(plan)
  const owner = ownerMember(plan, stream)
  return owner.current_age + (primaryAge - primary.current_age)
}

function ownerAlive(plan: Plan, stream: IncomeStream, primaryAge: number): boolean {
  const owner = ownerMember(plan, stream)
  const longevity = owner.longevity_age ?? plan.assumptions.longevity_default
  return ownerAgeForStream(plan, stream, primaryAge) <= longevity
}

export function streamActive(plan: Plan, stream: IncomeStream, primaryAge: number): boolean {
  const ownerAge = ownerAgeForStream(plan, stream, primaryAge)
  if (ownerAge < stream.start_age) return false
  if (stream.end_age != null && ownerAge > stream.end_age) return false
  return ownerAlive(plan, stream, primaryAge)
}

function realAmount(stream: IncomeStream, yearIndex: number, inflation: number): number {
  const amount = Math.max(0, stream.annual_amount)
  if (stream.inflation_adjusted) return amount
  return amount / (1 + inflation) ** yearIndex
}

export interface IncomeBreakdown {
  salary: number
  social_security: number
  pension: number
  other_income: number
  total: number
  portfolio_income: number
}

export function incomeBreakdown(
  plan: Plan,
  age: number,
  yearIndex: number,
  inflation: number,
): IncomeBreakdown {
  const breakdown: IncomeBreakdown = {
    salary: 0,
    social_security: 0,
    pension: 0,
    other_income: 0,
    total: 0,
    portfolio_income: 0,
  }

  for (const stream of plan.income_streams) {
    if (!streamActive(plan, stream, age)) continue
    const amount = realAmount(stream, yearIndex, inflation)
    if (stream.type === 'salary') breakdown.salary += amount
    else if (stream.type === 'social_security') breakdown.social_security += amount
    else if (stream.type === 'pension') breakdown.pension += amount
    else breakdown.other_income += amount
  }

  for (const property of plan.real_estate ?? []) {
    if (property.kind === 'rental') breakdown.other_income += Math.max(0, property.annual_net_income)
  }
  for (const business of plan.businesses ?? []) {
    breakdown.other_income += Math.max(0, business.annual_income)
  }

  const retirementAge = primaryMember(plan).retirement_age ?? 65
  if (age > (firstDeathPrimaryAge(plan) ?? Number.POSITIVE_INFINITY)) {
    const claimed = plan.income_streams
      .filter((stream) => stream.type === 'social_security' && stream.start_age <= ownerAgeForStream(plan, stream, age))
      .map((stream) => realAmount(stream, yearIndex, inflation))
    breakdown.social_security = claimed.length > 0 ? Math.max(...claimed) : 0
  }

  breakdown.total =
    breakdown.salary +
    breakdown.social_security +
    breakdown.pension +
    breakdown.other_income
  breakdown.portfolio_income =
    breakdown.social_security +
    breakdown.pension +
    breakdown.other_income +
    (age >= retirementAge ? breakdown.salary : 0)
  return breakdown
}

export function realIncome(
  plan: Plan,
  age: number,
  yearIndex: number,
  inflation: number,
): number {
  return incomeBreakdown(plan, age, yearIndex, inflation).portfolio_income
}

export function annualCashFlow(
  context: CashFlowContext,
  age: number,
  yearIndex: number,
): number {
  const income = realIncome(context.plan, age, yearIndex, context.inflation)
  const spending =
    age >= context.retirementAge
      ? livingSpending(context.plan, age, context.retirementAge)
      : 0
  const goals = extraGoalWithdrawals(context.plan, age, context.longevityAge)
  const savings =
    age < context.savingsUntilAge
      ? context.annualSavings / (1 + context.inflation) ** yearIndex
      : 0

  return income + savings - spending - goals
}

export function cashFlowForYear(
  plan: Plan,
  age: number,
  yearIndex: number,
  endingBalance: number,
  context: CashFlowContext,
): CashFlowYear {
  const income = incomeBreakdown(plan, age, yearIndex, context.inflation)
  const living = livingSpending(plan, age, context.retirementAge)
  const goals = extraGoalWithdrawals(plan, age, context.longevityAge)
  const savings =
    age < context.savingsUntilAge
      ? context.annualSavings / (1 + context.inflation) ** yearIndex
      : 0
  const net = annualCashFlow(context, age, yearIndex)
  const partner = partnerMember(plan)
  const partnerAge = partner
    ? partner.current_age + (age - primaryMember(plan).current_age)
    : undefined

  return {
    year: yearIndex,
    age,
    partner_age: partnerAge,
    salary: income.salary,
    social_security: income.social_security,
    pension: income.pension,
    other_income: income.other_income,
    total_income: income.total,
    living_spending: living,
    goal_outflows: goals,
    savings,
    portfolio_withdrawal: net < 0 ? -net : 0,
    portfolio_contribution: net > 0 ? net : 0,
    ending_balance: endingBalance,
    survivor: survivorFactor(plan, age) < 1,
    federal_tax: 0,
    state_tax: 0,
    niit: 0,
    irmaa: 0,
    total_tax: 0,
    rmd: 0,
    qcd: 0,
    roth_conversion: 0,
    realized_gains: 0,
    agi: 0,
    taxable_income: 0,
    marginal_rate: 0,
    effective_rate: 0,
    bracket_headroom: 0,
    irmaa_tier: 0,
    amt: 0,
    filing_status: '',
  }
}

export function cashFlowContext(plan: Plan): CashFlowContext {
  const member = primaryMember(plan)
  const currentAge = Math.round(member.current_age)
  return {
    plan,
    currentAge,
    retirementAge: Math.max(Math.round(member.retirement_age ?? 65), currentAge),
    savingsUntilAge: Math.max(currentAge, householdSavingsEndAge(plan)),
    longevityAge: householdHorizonAge(plan),
    annualSavings: Math.max(0, plan.annual_savings),
    inflation: plan.assumptions.inflation,
  }
}
