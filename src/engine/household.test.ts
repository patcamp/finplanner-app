import { describe, expect, it } from 'vitest'
import {
  createCollegeGoal,
  createSamplePlan,
  defaultCollegeTiming,
  householdHorizonAge,
} from '../data/defaults'
import { annualCashFlow, goalWithdrawals, realIncome } from './cashflow'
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

    expect(realIncome(plan, 66, 14, 0.025)).toBe(0)
    expect(realIncome(plan, 67, 15, 0.025)).toBe(36000)
  })

  it('reduces retirement withdrawals from the portfolio', () => {
    const base = createSamplePlan()
    const withIncome = createSamplePlan()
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
      currentAge: 52,
      retirementAge: 65,
      savingsUntilAge: 65,
      longevityAge: 95,
      annualSavings: withIncome.annual_savings,
      inflation: withIncome.assumptions.inflation,
    }

    expect(annualCashFlow(context, 70, 18)).toBe(-80000)
    expect(deterministicEndingValue(withIncome)).toBeGreaterThan(
      deterministicEndingValue(base),
    )
  })
})

describe('partner household', () => {
  it('extends the horizon to the last household longevity', () => {
    const plan = createSamplePlan()
    plan.household.partner_name = 'Alex'
    plan.household.members.push({
      name: 'Alex',
      current_age: 48,
      retirement_age: 67,
      longevity_age: 98,
      role: 'partner',
    })

    expect(householdHorizonAge(plan)).toBe(102)
    expect(resolveInputs(plan).longevityAge).toBe(102)
    expect(resolveInputs(plan).savingsUntilAge).toBe(71)

    const result = simulatePlan(plan, { trials: 30, seed: DEFAULT_SEED })
    expect(result.planning_horizon_age).toBe(102)
    expect(result.trajectory).toHaveLength(102 - 52 + 1)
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
    })
    const base = simulatePlan(plan, { trials: 40, seed: DEFAULT_SEED })

    expect(result.trajectory[0]?.portfolio_value).toBe(1_800_000)
    expect(base.trajectory.find((point) => point.age === 64)?.portfolio_value).toBeGreaterThan(
      0,
    )
    const stressedAtRetirement = result.trajectory.find((point) => point.age === 66)
    const baseAtRetirement = base.trajectory.find((point) => point.age === 66)
    expect(stressedAtRetirement?.portfolio_value ?? 0).toBeLessThan(
      baseAtRetirement?.portfolio_value ?? 0,
    )
  })
})

describe('goal timing', () => {
  it('defaults college to start six years after the current age', () => {
    const plan = createSamplePlan()
    expect(defaultCollegeTiming(52)).toEqual({ start_age: 58, end_age: 61 })
    const college = createCollegeGoal(plan)
    expect(college.start_age).toBe(58)
    expect(college.end_age).toBe(61)

    plan.goals.push(college)
    expect(goalWithdrawals(plan, 52, 95)).toBe(0)
    expect(goalWithdrawals(plan, 58, 95)).toBe(35000)
  })

  it('honors edited start and end ages', () => {
    const plan = createSamplePlan()
    plan.goals.push({
      id: 'goal-college',
      type: 'college',
      name: 'College',
      priority: 'want',
      annual_amount: 35000,
      start_age: 60,
      end_age: 62,
    })

    expect(goalWithdrawals(plan, 59, 95)).toBe(0)
    expect(goalWithdrawals(plan, 60, 95)).toBe(35000)
    expect(goalWithdrawals(plan, 62, 95)).toBe(35000)
    expect(goalWithdrawals(plan, 63, 95)).toBe(0)
  })
})
