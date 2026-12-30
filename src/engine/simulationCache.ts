import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'
import type { SimulationOptions } from './simulate'
import { planCacheKey } from './meetingRun'
import { simulatePlanAsync } from './simulateClient'

const cache = new Map<string, ResultSummary>()
const inflight = new Map<string, Promise<ResultSummary>>()

export function simulationCacheKey(plan: Plan, scenario: Scenario | undefined, options: SimulationOptions | undefined): string {
  return `${planCacheKey(plan)}|${scenario?.id ?? ''}|${JSON.stringify(options ?? {})}`
}

export function readSimulationCache(key: string): ResultSummary | undefined {
  return cache.get(key)
}

export function writeSimulationCache(key: string, result: ResultSummary): void {
  cache.set(key, result)
}

export function clearSimulationCache(): void {
  cache.clear()
  inflight.clear()
}

export function simulatePlanCached(
  plan: Plan,
  options: SimulationOptions | undefined,
  scenario?: Scenario,
): Promise<ResultSummary> {
  const key = simulationCacheKey(plan, scenario, options)
  const cached = cache.get(key)
  if (cached) return Promise.resolve(cached)
  const pending = inflight.get(key)
  if (pending) return pending
  const next = simulatePlanAsync(plan, options, scenario).then((result) => {
    cache.set(key, result)
    inflight.delete(key)
    return result
  })
  inflight.set(key, next)
  return next
}
