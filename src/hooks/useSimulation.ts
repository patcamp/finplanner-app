import { useEffect, useState } from 'react'
import { readSimulationCache, simulatePlanCached, simulationCacheKey } from '../engine/simulationCache'
import type { SimulationOptions } from '../engine/simulate'
import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'

export function useSimulation(
  plan: Plan | null,
  scenario?: Scenario,
  options?: SimulationOptions,
) {
  const key = plan ? simulationCacheKey(plan, scenario, options) : ''
  const [result, setResult] = useState<ResultSummary | null>(() => (key ? readSimulationCache(key) ?? null : null))
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!plan) {
      setResult(null)
      setPending(false)
      return
    }
    const cached = readSimulationCache(key)
    if (cached) {
      setResult(cached)
      setPending(false)
      return
    }
    let cancelled = false
    setResult(null)
    queueMicrotask(() => {
      if (!cancelled) setPending(true)
    })
    simulatePlanCached(plan, options, scenario)
      .then((next) => {
        if (!cancelled) {
          setResult(next)
          setPending(false)
        }
      })
      .catch(() => {
        if (!cancelled) setPending(false)
      })
    return () => {
      cancelled = true
    }
  }, [plan, scenario, options, key])

  return { result, pending }
}
