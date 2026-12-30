import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { simulatePlan, simulateScenario, type SimulationOptions } from './simulate'
import type { SimulationRequest } from './worker'

let worker: Worker | null = null
let nextId = 1
const pending = new Map<
  number,
  { resolve: (result: ResultSummary) => void; reject: (error: Error) => void }
>()

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<{ id: number; result: ResultSummary }>) => {
      const entry = pending.get(event.data.id)
      if (!entry) return
      pending.delete(event.data.id)
      entry.resolve(event.data.result)
    }
    worker.onerror = () => {
      for (const entry of pending.values()) {
        entry.reject(new Error('Simulation worker failed'))
      }
      pending.clear()
      worker = null
    }
    return worker
  } catch {
    return null
  }
}

export function simulatePlanAsync(
  plan: Plan,
  options?: SimulationOptions,
  scenario?: Scenario,
): Promise<ResultSummary> {
  const fallback = () =>
    Promise.resolve(
      scenario ? simulateScenario(plan, scenario, options) : simulatePlan(plan, options),
    )
  const instance = getWorker()
  if (!instance) return fallback()

  const id = nextId
  nextId += 1
  const request: SimulationRequest = { id, plan, scenario, options }
  return new Promise<ResultSummary>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    instance.postMessage(request)
  }).catch(() => fallback())
}
