import { describe, expect, it } from 'vitest'
import {
  createCollegeGoal,
  createSamplePlan,
  defaultCollegeTiming,
  firstDeathPrimaryAge,
  householdHorizonAge,
} from '../data/defaults'
import {
  annualCashFlow,
  extraGoalWithdrawals,
  goalWithdrawals,
  livingSpending,
  realIncome,
} from './cashflow'
import { applyScenario, findScenario } from './scenarios'
import {
  DEFAULT_SEED,
  deterministicEndingValue,
  resolveInputs,
  simulatePlan,
  simulateScenario,
} from './simulate'

describe('income streams', () => {
  it('adds inflation-adjusted income after the start age', () => {
    const plan = createSamplePlan()
    plan.income_streams = [
      {
        id: 'income-ss',
        type: 'social_security',
        owner: 'primary',
        annual_amount: 36000,
        start_age: 67,
        inflation_adjusted: true,
      },
    ]

    expect(realIncome(plan, 66, 8, 0.025)).toBe(0)
    expect(realIncome(plan, 67, 9, 0.025)).toBe(36000)
  })

  it('stops income after the end age', () => {
    const plan = createSamplePlan()
    plan.income_streams = [
      {
        id: 'income-other',
        type: 'other',
        owner: 'primary',
        annual_amount: 12000,
        start_age: 65,
        end_age: 70,
        inflation_adjusted: true,
      },
    ]

    expect(realIncome(plan, 70, 12, 0.025)).toBe(12000)
    expect(realIncome(plan, 71, 13, 0.025)).toBe(0)
  })

  it('reduces retirement withdrawals from the portfolio', () => {
    const base = createSamplePlan()
    base.income_streams = []
    base.goals = base.goals.filter((goal) => goal.type === 'retirement_spending')
    const withIncome = createSamplePlan()
    withIncome.goals = withIncome.goals.filter((goal) => goal.type === 'retirement_spending')
    withIncome.income_streams = [
      {
        id: 'income-pension',
        type: 'pension',
        owner: 'primary',
        annual_amount: 40000,
        start_age: 65,
        inflation_adjusted: true,
      },
    ]

    const context = {
      plan: withIncome,
      currentAge: 58,
      retirementAge: 65,
      savingsUntilAge: 66,
      longevityAge: 97,
      annualSavings: withIncome.annual_savings,
      inflation: withIncome.assumptions.inflation,
    }

    expect(annualCashFlow(context, 70, 12)).toBe(-100000)
    expect(deterministicEndingValue(withIncome)).toBeGreaterThan(
      deterministicEndingValue(base),
    )
  })
})

describe('partner household', () => {
  it('extends the horizon to the last household longevity', () => {
    const plan = createSamplePlan()
    expect(householdHorizonAge(plan)).toBe(97)
    expect(resolveInputs(plan).longevityAge).toBe(97)
    expect(resolveInputs(plan).savingsUntilAge).toBe(66)

    const result = simulatePlan(plan, {
      trials: 30,
      seed: DEFAULT_SEED,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    expect(result.planning_horizon_age).toBe(97)
    expect(result.trajectory).toHaveLength(97 - 58 + 1)
  })
})

describe('survivor spending', () => {
  it('reduces household spending after the first death', () => {
    const plan = createSamplePlan()
    plan.household.members = plan.household.members.map((member) =>
      member.role === 'primary' ? { ...member, longevity_age: 90 } : member,
    )
    plan.spending.survivor_spending_percent = 0.75
    const deathAge = firstDeathPrimaryAge(plan)
    expect(deathAge).toBe(90)

    expect(livingSpending(plan, 90, 65)).toBe(140000)
    expect(livingSpending(plan, 91, 65)).toBe(105000)

    const result = simulatePlan(plan, {
      trials: 20,
      seed: 5,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    const before = result.cash_flow.find((row) => row.age === 90)
    const after = result.cash_flow.find((row) => row.age === 91)
    expect(before?.survivor).toBe(false)
    expect(after?.survivor).toBe(true)
    expect(after?.living_spending).toBe(105000)
  })
})

describe('cash flow', () => {
  it('records income by source, spending, withdrawals, and ending balance', () => {
    const plan = createSamplePlan()
    const result = simulatePlan(plan, {
      trials: 20,
      seed: DEFAULT_SEED,
      includeDrivers: false,
      includeSupportedSpending: false,
    })
    const working = result.cash_flow.find((row) => row.age === 58)
    const retired = result.cash_flow.find((row) => row.age === 68)

    expect(working?.salary).toBeGreaterThan(0)
    expect(working?.savings).toBeGreaterThan(0)
    expect(retired?.social_security).toBeGreaterThan(0)
    expect(retired?.living_spending).toBe(140000)
    expect(retired?.goal_outflows).toBe(8000)
    expect((retired?.portfolio_withdrawal ?? 0) + (retired?.social_security ?? 0)).toBeGreaterThan(
      0,
    )
    expect(retired?.ending_balance).toBeGreaterThan(0)

    const firstRetirement = result.cash_flow.find((row) => row.age === 65)
    expect(firstRetirement).toBeDefined()
    const need =
      (firstRetirement?.living_spending ?? 0) + (firstRetirement?.goal_outflows ?? 0)
    const covered =
      (firstRetirement?.salary ?? 0) +
      (firstRetirement?.social_security ?? 0) +
      (firstRetirement?.pension ?? 0) +
      (firstRetirement?.other_income ?? 0) +
      (firstRetirement?.portfolio_withdrawal ?? 0) +
      (firstRetirement?.savings ?? 0)
    expect(covered).toBeGreaterThanOrEqual(need - 1)
    expect(result.cash_flow.at(-1)?.age).toBe(97)
  })
})

describe('behavioral timing', () => {
  it('keeps the opening portfolio intact and applies the drop at retirement', () => {
    const plan = createSamplePlan()
    const applied = applyScenario(plan, findScenario(plan, 'scenario-go-to-cash'))
    expect(applied.assumptions.sequence_stress_start).toBe('retirement')

    const result = simulateScenario(plan, findScenario(plan, 'scenario-go-to-cash'), {
      trials: 40,
      seed: DEFAULT_SEED,
      includeDrivers: false,
    })
    const base = simulatePlan(plan, {
      trials: 40,
      seed: DEFAULT_SEED,
      includeDrivers: false,
    })

    expect(result.trajectory[0]?.portfolio_value).toBe(1_550_000)
    const stressedAtRetirement = result.trajectory.find((point) => point.age === 66)
    const baseAtRetirement = base.trajectory.find((point) => point.age === 66)
    expect(stressedAtRetirement?.portfolio_value ?? 0).toBeLessThan(
      baseAtRetirement?.portfolio_value ?? 0,
    )
    expect(result.behavioral_delta?.success_rate_delta).toBeLessThanOrEqual(0)
  })
})

describe('goal timing', () => {
  it('defaults college to start six years after the current age', () => {
    const plan = createSamplePlan()
    expect(defaultCollegeTiming(58)).toEqual({ start_age: 64, end_age: 67 })
    const college = createCollegeGoal(plan)
    expect(college.start_age).toBe(64)
    expect(college.end_age).toBe(67)

    plan.goals.push(college)
    expect(extraGoalWithdrawals(plan, 58, 97)).toBe(0)
    expect(extraGoalWithdrawals(plan, 64, 97)).toBe(35000)
  })

  it('honors edited start and end ages', () => {
    const plan = createSamplePlan()
    plan.goals = plan.goals.filter((goal) => goal.type === 'retirement_spending')
    plan.goals.push({
      id: 'goal-college',
      type: 'college',
      name: 'College',
      priority: 'want',
      annual_amount: 35000,
      start_age: 60,
      end_age: 62,
    })

    expect(goalWithdrawals(plan, 59, 97)).toBe(0)
    expect(goalWithdrawals(plan, 60, 97)).toBe(35000)
    expect(goalWithdrawals(plan, 62, 97)).toBe(35000)
    expect(goalWithdrawals(plan, 63, 97)).toBe(0)
  })
})
