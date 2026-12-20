import {
  partnerMember,
  primaryMember,
  retirementSpending,
} from '../data/defaults'
import type { Goal, IncomeStream, Plan } from '../types/plan'

export interface CashFlowContext {
  plan: Plan
  currentAge: number
  retirementAge: number
  savingsUntilAge: number
  longevityAge: number
  annualSavings: number
  inflation: number
}

function goalActive(goal: Goal, age: number, longevityAge: number): boolean {
  const start = goal.start_age ?? 0
  const end = goal.end_age ?? longevityAge
  return age >= start && age <= end
}

/**
 * Goal withdrawals in today's dollars.
 * Retirement spending comes from the retirement goal, or from the spending baseline
 * when that goal is absent. Other goals add their own amounts in active years.
 * A legacy goal is treated as a one-time amount in its end year.
 */
export function goalWithdrawals(plan: Plan, age: number, longevityAge: number): number {
  const retirementGoal = plan.goals.find((goal) => goal.type === 'retirement_spending')
  let total = 0

  if (retirementGoal) {
    if (goalActive(retirementGoal, age, longevityAge)) {
      total += Math.max(0, retirementGoal.annual_amount)
    }
  } else {
    const member = primaryMember(plan)
    const retirementAge = member.retirement_age ?? 65
    if (age >= retirementAge && age <= longevityAge) {
      total += Math.max(0, retirementSpending(plan))
    }
  }

  for (const goal of plan.goals) {
    if (goal.type === 'retirement_spending') continue
    if (goal.type === 'legacy') {
      const legacyAge = goal.end_age ?? goal.start_age ?? longevityAge
      if (age === legacyAge) total += Math.max(0, goal.annual_amount)
      continue
    }
    if (goalActive(goal, age, longevityAge)) {
      total += Math.max(0, goal.annual_amount)
    }
  }

  return total
}

function ownerAgeForStream(plan: Plan, stream: IncomeStream, primaryAge: number): number {
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  const owner =
    stream.owner === 'partner'
      ? partner
      : stream.owner && stream.owner !== 'primary'
        ? plan.household.members.find((member) => member.name === stream.owner)
        : primary

  if (!owner) return primaryAge
  return owner.current_age + (primaryAge - primary.current_age)
}

export function realIncome(
  plan: Plan,
  age: number,
  yearIndex: number,
  inflation: number,
): number {
  return plan.income_streams.reduce((sum, stream) => {
    if (ownerAgeForStream(plan, stream, age) < stream.start_age) return sum
    if (stream.inflation_adjusted) return sum + Math.max(0, stream.annual_amount)
    return sum + Math.max(0, stream.annual_amount) / (1 + inflation) ** yearIndex
  }, 0)
}

/**
 * Net cash flow for the year that begins at `age`, in today's dollars.
 * Working years add savings. Goal withdrawals are inflation-adjusted, so they
 * stay constant in real terms. Savings stay at the entered nominal amount.
 */
export function annualCashFlow(
  context: CashFlowContext,
  age: number,
  yearIndex: number,
): number {
  const income = realIncome(context.plan, age, yearIndex, context.inflation)
  const withdrawals = goalWithdrawals(context.plan, age, context.longevityAge)
  const savings =
    age < context.savingsUntilAge
      ? context.annualSavings / (1 + context.inflation) ** yearIndex
      : 0

  return income + savings - withdrawals
}
