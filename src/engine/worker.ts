import type { Plan, Scenario } from '../types/plan'
import { simulatePlan, simulateScenario, type SimulationOptions } from './simulate'

export interface SimulationRequest {
  id: number
  plan: Plan
  scenario?: Scenario
  options?: SimulationOptions
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<SimulationRequest>) => void) | null
  postMessage: (message: unknown) => void
}

workerScope.onmessage = (event: MessageEvent<SimulationRequest>) => {
  const { id, plan, scenario, options } = event.data
  const result = scenario
    ? simulateScenario(plan, scenario, options)
    : simulatePlan(plan, options)
  workerScope.postMessage({ id, result })
}
