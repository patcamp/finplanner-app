import type { Plan } from '../types/plan'
import { simulatePlan, type SimulationOptions } from './simulate'
import { simulatePlanAsync } from './simulateClient'

export const MEETING_BASE_OPTIONS = {
  includeDrivers: false,
  includeComparisons: false,
  includeSupportedSpending: false,
} as const satisfies SimulationOptions

export const MEETING_SPENDING_OPTIONS = {
  trials: 1,
  includeDrivers: false,
  includeComparisons: false,
  includeSupportedSpending: true,
  includeCashFlow: false,
} as const satisfies SimulationOptions

export interface MeetingFigures {
  successRate: number
  supportedSpending: number
  supportedAboveBound: boolean
  supportedBound: number
}

const cache = new Map<string, MeetingFigures>()

export function planCacheKey(plan: Plan): string {
  return JSON.stringify(plan)
}

export function meetingFiguresFromPlan(plan: Plan): MeetingFigures {
  const key = planCacheKey(plan)
  const cached = cache.get(key)
  if (cached) return cached
  const headline = simulatePlan(plan, MEETING_BASE_OPTIONS)
  const spending = simulatePlan(plan, MEETING_SPENDING_OPTIONS)
  const figures = {
    successRate: headline.success_rate,
    supportedSpending: spending.supported_annual_spending,
    supportedAboveBound: spending.supported_spending_above_bound,
    supportedBound: spending.supported_spending_bound,
  }
  cache.set(key, figures)
  return figures
}

export async function loadMeetingFigures(plan: Plan): Promise<MeetingFigures> {
  const key = planCacheKey(plan)
  const cached = cache.get(key)
  if (cached) return cached
  const headline = await simulatePlanAsync(plan, MEETING_BASE_OPTIONS)
  const spending = await simulatePlanAsync(plan, MEETING_SPENDING_OPTIONS)
  const figures = {
    successRate: headline.success_rate,
    supportedSpending: spending.supported_annual_spending,
    supportedAboveBound: spending.supported_spending_above_bound,
    supportedBound: spending.supported_spending_bound,
  }
  cache.set(key, figures)
  return figures
}

export function fundedStatus(rate: number): 'On track' | 'Watch' | 'Needs attention' {
  if (rate >= 0.9) return 'On track'
  if (rate >= 0.8) return 'Watch'
  return 'Needs attention'
}
