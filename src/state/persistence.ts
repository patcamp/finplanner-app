import { createSamplePlan } from '../data/defaults'
import { DEFAULT_SCENARIOS } from '../data/scenarios'
import type { Plan } from '../types/plan'

export const PLAN_STORAGE_KEY = 'finplanner.plan.v1'

function isPlanShape(value: unknown): value is Plan {
  if (!value || typeof value !== 'object') return false
  const plan = value as Partial<Plan>
  return Boolean(
    plan.household &&
      Array.isArray(plan.household.members) &&
      Array.isArray(plan.goals) &&
      Array.isArray(plan.asset_buckets) &&
      plan.assumptions &&
      plan.spending,
  )
}

export function normalizePlan(plan: Plan): Plan {
  const sample = createSamplePlan(plan.created_at)
  const scenarios = DEFAULT_SCENARIOS.map((scenario) => {
    const existing = plan.scenarios?.find((item) => item.id === scenario.id)
    return existing
      ? { ...scenario, ...existing, overrides: { ...scenario.overrides, ...existing.overrides } }
      : { ...scenario, overrides: { ...scenario.overrides } }
  })

  return {
    ...sample,
    ...plan,
    household: {
      ...sample.household,
      ...plan.household,
      members:
        plan.household.members.length > 0
          ? plan.household.members.map((member) => ({ ...member }))
          : sample.household.members,
    },
    goals: plan.goals.length > 0 ? plan.goals : sample.goals,
    income_streams: Array.isArray(plan.income_streams) ? plan.income_streams : [],
    spending: { ...sample.spending, ...plan.spending },
    asset_buckets:
      plan.asset_buckets.length > 0 ? plan.asset_buckets : sample.asset_buckets,
    assumptions: { ...sample.assumptions, ...plan.assumptions },
    scenarios,
  }
}

export function loadStoredPlan(): Plan {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY)
    if (!raw) return createSamplePlan()
    const parsed: unknown = JSON.parse(raw)
    if (!isPlanShape(parsed)) return createSamplePlan()
    return normalizePlan(parsed)
  } catch {
    return createSamplePlan()
  }
}

export function savePlan(plan: Plan): void {
  localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan))
}

export function clearStoredPlan(): void {
  localStorage.removeItem(PLAN_STORAGE_KEY)
}
