import { useEffect, useState } from 'react'
import { simulatePlanAsync } from '../engine/simulateClient'
import type { SimulationOptions } from '../engine/simulate'
import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'

export function useSimulation(
  plan: Plan | null,
  scenario?: Scenario,
  options?: SimulationOptions,
) {
  const [result, setResult] = useState<ResultSummary | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!plan) {
      setResult(null)
      setPending(false)
      return
    }
    let cancelled = false
    setResult(null)
    queueMicrotask(() => {
      if (!cancelled) setPending(true)
    })
    simulatePlanAsync(plan, options, scenario)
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
  }, [plan, scenario, options])

  return { result, pending }
}
