import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { extraGoalWithdrawals } from './cashflow'
import { applyScenario, findScenario } from './scenarios'
import {
  DEFAULT_SEED,
  deterministicEndingValue,
  simulatePlan,
  simulateScenario,
} from './simulate'
import { sumBuckets } from './withdrawals'

const FAST = {
  trials: 40,
  seed: DEFAULT_SEED,
  includeDrivers: false,
} as const

describe('scenarios', () => {
  it('applies only the sparse what-if override', () => {
    const plan = createSamplePlan()
    const scenario = findScenario(plan, 'scenario-spend-more')
    const applied = applyScenario(plan, scenario)

    expect(applied.goals[0]?.annual_amount).toBe(150000)
    expect(plan.goals[0]?.annual_amount).toBe(140000)
    expect(applied.assumptions.real_return).toBe(plan.assumptions.real_return)
  })

  it('uses the same engine and lowers the ending value when spending more', () => {
    const plan = createSamplePlan()
    const base = simulateScenario(plan, findScenario(plan, 'scenario-base'), FAST)
    const spendMore = simulateScenario(plan, findScenario(plan, 'scenario-spend-more'), FAST)

    expect(spendMore.deterministic_ending_value).toBeLessThan(base.deterministic_ending_value)
    expect(spendMore.behavioral_delta).toBeNull()
  })

  it('shows a behavioral delta against funded share and supported spending', () => {
    const plan = createSamplePlan()
    const result = simulateScenario(plan, findScenario(plan, 'scenario-go-to-cash'), {
      trials: 80,
      seed: DEFAULT_SEED,
      includeDrivers: false,
    })

    expect(result.behavioral_delta).not.toBeNull()
    expect(result.assumption_snapshot.sequence_stress_enabled).toBe(true)
    expect(result.behavioral_delta?.scenario_success_rate).toBeLessThanOrEqual(
      result.behavioral_delta?.base_success_rate ?? 1,
    )
    expect(result.trajectory[0]?.portfolio_value).toBe(1_890_000)
  })

  it('models a retirement downturn as a separate behavioral case', () => {
    const plan = createSamplePlan()
    const applied = applyScenario(plan, findScenario(plan, 'scenario-downturn'))
    expect(applied.assumptions.behavioral_case).toBe('retirement_downturn')
    const result = simulateScenario(plan, findScenario(plan, 'scenario-downturn'), FAST)
    const base = simulatePlan(plan, FAST)
    expect(result.deterministic_ending_value).toBeLessThan(base.deterministic_ending_value)
  })

  it('rescales Social Security when claiming age changes', () => {
    const plan = createSamplePlan()
    const early = applyScenario(plan, findScenario(plan, 'scenario-ss-62'))
    const delayed = applyScenario(plan, findScenario(plan, 'scenario-ss-70'))
    const earlyPrimary = early.income_streams.find((stream) => stream.id === 'income-ss-jordan')
    const delayedPrimary = delayed.income_streams.find((stream) => stream.id === 'income-ss-jordan')
    expect(earlyPrimary?.start_age).toBe(62)
    expect(delayedPrimary?.start_age).toBe(70)
    expect(earlyPrimary?.annual_amount ?? 0).toBeLessThan(38400)
    expect(delayedPrimary?.annual_amount ?? 0).toBeGreaterThan(38400)
  })
})

describe('multi-goal and buckets', () => {
  it('sums asset buckets for the opening portfolio', () => {
    const plan = createSamplePlan()
    expect(sumBuckets(plan.asset_buckets)).toBe(1_890_000)
    expect(plan.accounts.reduce((sum, account) => sum + account.current_value, 0)).toBe(1_890_000)
    expect(
      simulatePlan(plan, {
        trials: 20,
        seed: 3,
        includeDrivers: false,
        includeSupportedSpending: false,
      }).trajectory[0]?.portfolio_value,
    ).toBe(1_890_000)
  })

  it('withdraws an added college goal during its active years', () => {
    const plan = createSamplePlan()
    plan.goals.push({
      id: 'goal-college',
      type: 'college',
      name: 'College',
      priority: 'want',
      annual_amount: 35000,
      start_age: 58,
      end_age: 61,
    })

    expect(extraGoalWithdrawals(plan, 58, 97)).toBe(35000)
    expect(deterministicEndingValue(plan)).toBeLessThan(
      deterministicEndingValue(createSamplePlan()),
    )
  })
})
