import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { goalWithdrawals } from './cashflow'
import { applyScenario, findScenario } from './scenarios'
import {
  DEFAULT_SEED,
  deterministicEndingValue,
  simulatePlan,
  simulateScenario,
} from './simulate'
import { sumBuckets } from './withdrawals'

describe('scenarios', () => {
  it('applies only the sparse what-if override', () => {
    const plan = createSamplePlan()
    const scenario = findScenario(plan, 'scenario-spend-more')
    const applied = applyScenario(plan, scenario)

    expect(applied.goals[0]?.annual_amount).toBe(130000)
    expect(plan.goals[0]?.annual_amount).toBe(120000)
    expect(applied.assumptions.real_return).toBe(plan.assumptions.real_return)
  })

  it('uses the same engine and lowers the ending value when spending more', () => {
    const plan = createSamplePlan()
    const base = simulateScenario(plan, findScenario(plan, 'scenario-base'), {
      trials: 40,
      seed: DEFAULT_SEED,
    })
    const spendMore = simulateScenario(plan, findScenario(plan, 'scenario-spend-more'), {
      trials: 40,
      seed: DEFAULT_SEED,
    })

    expect(spendMore.median_ending_value).toBeLessThan(base.median_ending_value)
    expect(spendMore.behavioral_delta).toBeNull()
  })

  it('shows a behavioral delta against the base range', () => {
    const plan = createSamplePlan()
    const result = simulateScenario(plan, findScenario(plan, 'scenario-go-to-cash'), {
      trials: 80,
      seed: DEFAULT_SEED,
    })

    expect(result.behavioral_delta).not.toBeNull()
    expect(result.assumption_snapshot.sequence_stress_enabled).toBe(true)
    expect(result.median_ending_value).toBeLessThan(
      result.behavioral_delta?.base_range_high ?? 0,
    )
    expect(result.behavioral_delta?.median_ending_delta ?? 0).toBeLessThan(0)
    expect(result.trajectory[0]?.portfolio_value).toBe(1_800_000)
    const beforeDrop = result.trajectory.find((point) => point.age === 65)
    const afterDrop = result.trajectory.find((point) => point.age === 66)
    expect(beforeDrop).toBeDefined()
    expect(afterDrop).toBeDefined()
    expect(afterDrop!.portfolio_value).toBeLessThan(beforeDrop!.portfolio_value * 0.85)
  })

  it('raises the ending value when the save-more what-if is applied', () => {
    const plan = createSamplePlan()
    const base = simulateScenario(plan, findScenario(plan, 'scenario-base'), {
      trials: 40,
      seed: DEFAULT_SEED,
    })
    const saveMore = simulateScenario(plan, findScenario(plan, 'scenario-save-more'), {
      trials: 40,
      seed: DEFAULT_SEED,
    })

    expect(saveMore.median_ending_value).toBeGreaterThan(base.median_ending_value)
  })
})

describe('multi-goal and buckets', () => {
  it('sums asset buckets for the opening portfolio', () => {
    const plan = createSamplePlan()
    expect(sumBuckets(plan.asset_buckets)).toBe(1_800_000)
    expect(simulatePlan(plan, { trials: 20, seed: 3 }).trajectory[0]?.portfolio_value).toBe(
      1_800_000,
    )
  })

  it('withdraws an added college goal during its active years', () => {
    const plan = createSamplePlan()
    plan.goals.push({
      id: 'goal-college',
      type: 'college',
      name: 'College',
      priority: 'want',
      annual_amount: 35000,
      start_age: 52,
      end_age: 55,
    })

    expect(goalWithdrawals(plan, 53, 95)).toBe(35000)
    expect(goalWithdrawals(plan, 66, 95)).toBe(120000)
    expect(deterministicEndingValue(plan)).toBeLessThan(
      deterministicEndingValue(createSamplePlan()),
    )
  })

  it('uses delayed default timing for a college goal', () => {
    const plan = createSamplePlan()
    const college = {
      id: 'goal-college',
      type: 'college' as const,
      name: 'College',
      priority: 'want' as const,
      annual_amount: 35000,
      start_age: 58,
      end_age: 61,
    }
    plan.goals.push(college)

    expect(goalWithdrawals(plan, 52, 95)).toBe(0)
    expect(goalWithdrawals(plan, 58, 95)).toBe(35000)
    expect(goalWithdrawals(plan, 62, 95)).toBe(0)
  })
})
