import { createSamplePlan } from '../data/defaults'
import { applyScenario } from './scenarios'
import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'
import {
  buildPlanComparisons,
  medianPathMetrics,
  monteCarloSupportedSpending,
  simulatePlan,
  simulateScenario,
  type SimulationOptions,
} from './simulate'
import type { SleeveBalances } from './withdrawals'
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

const trialPool: Worker[] = []

if (typeof Worker !== 'undefined') {
  queueMicrotask(() => {
    for (let index = 0; index < 4; index += 1) poolWorker(index)
  })
}

function poolWorker(index: number): Worker {
  const existing = trialPool[index]
  if (existing) return existing
  const worker = new Worker(new URL('./trialWorker.ts', import.meta.url), { type: 'module' })
  trialPool[index] = worker
  worker.postMessage({
    id: -1 - index,
    plan: createSamplePlan(),
    trials: 1,
    seed: 1,
    start: 0,
    count: 1,
  })
  return worker
}

function runSlice(
  plan: Plan,
  trials: number,
  seed: number,
  start: number,
  count: number,
  workerIndex: number,
): Promise<
  Array<{
    values: number[]
    depleted: boolean
    lifetimeTaxes?: number
    irmaaTotal?: number
    endingSleeves?: SleeveBalances
  }>
> {
  return new Promise((resolve, reject) => {
    const worker = poolWorker(workerIndex)
    const id = nextId
    nextId += 1
    const onMessage = (
      event: MessageEvent<{
        id: number
        slices: Array<{
          values: number[]
          depleted: boolean
          lifetimeTaxes?: number
          irmaaTotal?: number
          endingSleeves?: SleeveBalances
        }>
      }>,
    ) => {
      if (event.data.id !== id) return
      worker.removeEventListener('message', onMessage)
      worker.removeEventListener('error', onError)
      resolve(event.data.slices)
    }
    const onError = () => {
      worker.removeEventListener('message', onMessage)
      worker.removeEventListener('error', onError)
      reject(new Error('Trial worker failed'))
    }
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', onError)
    worker.postMessage({ id, plan, trials, seed, start, count })
  })
}

async function simulateWithPool(
  plan: Plan,
  options: SimulationOptions | undefined,
  scenario: Scenario | undefined,
): Promise<ResultSummary> {
  const trials = options?.trials ?? 1000
  const seed = options?.seed ?? 20261220
  const poolSize = Math.min(4, Math.max(1, trials))
  const slice = Math.ceil(trials / poolSize)
  const activePlan = scenario ? applyScenario(plan, scenario) : plan
  const slices = await Promise.all(
    Array.from({ length: poolSize }, (_, index) => {
      const start = index * slice
      const count = Math.max(0, Math.min(slice, trials - start))
      return count === 0
        ? Promise.resolve([])
        : runSlice(activePlan, trials, seed, start, count, index)
    }),
  )
  const trialResults = slices.flat()
  const summary = scenario
    ? simulateScenario(plan, scenario, { ...options, trials: 1, includeDrivers: false, includeComparisons: false })
    : simulatePlan(plan, { ...options, trials: 1, includeDrivers: false, includeComparisons: false })
  const years = summary.confidence_band.length
  const bands = summary.confidence_band.map((point, yearIndex) => {
    const column = trialResults
      .map((trial) => trial.values[yearIndex] ?? 0)
      .sort((a, b) => a - b)
    const at = (p: number) => column[Math.min(column.length - 1, Math.floor((column.length - 1) * p))] ?? 0
    return {
      ...point,
      p10: at(0.1),
      p25: at(0.25),
      p50: at(0.5),
      p75: at(0.75),
      p90: at(0.9),
    }
  })
  const successRate =
    trialResults.filter((trial) => !trial.depleted && (trial.values.at(-1) ?? 0) > 0).length /
    Math.max(1, trialResults.length)
  const endings = trialResults.map((trial) => trial.values.at(-1) ?? 0).sort((a, b) => a - b)
  void years
  const median = trialResults.some((trial) => trial.lifetimeTaxes != null)
    ? medianPathMetrics(scenario ? applyScenario(plan, scenario) : plan, trialResults)
    : null
  const comparisons =
    !scenario && options?.includeComparisons
      ? buildPlanComparisons(plan, seed, trials, successRate)
      : null
  return {
    ...summary,
    confidence_band: bands,
    success_rate: successRate,
    withdrawal_comparison: comparisons?.withdrawal ?? summary.withdrawal_comparison,
    roth_comparison: comparisons?.roth ?? summary.roth_comparison,
    planning_comparison: comparisons?.planning ?? summary.planning_comparison,
    trials: trialResults.length,
    median_lifetime_taxes: median?.lifetime_taxes ?? summary.median_lifetime_taxes,
    median_path_ending: median?.ending_after_tax_wealth ?? summary.median_path_ending,
    median_irmaa: median?.irmaa_total ?? summary.median_irmaa,
    median_heirs: median?.after_tax_estate_to_heirs ?? summary.median_heirs,
    median_ending_value: endings[Math.floor(endings.length * 0.5)] ?? 0,
    mean_ending_value: endings.reduce((sum, value) => sum + value, 0) / Math.max(1, endings.length),
    ending_range_low: bands.at(-1)?.p25 ?? 0,
    ending_range_high: bands.at(-1)?.p75 ?? 0,
    primary_outcome: `Funded through age ${summary.planning_horizon_age} in ${Math.round(successRate * 100)}% of paths.`,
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
  if (typeof Worker !== 'undefined' && (options?.trials ?? 1000) >= 200) {
    return simulateWithPool(plan, { ...options, includeDrivers: false }, scenario)
      .then(async (summary) => {
        if (!options?.includeDrivers) return summary
        const driverSummary = await new Promise<ResultSummary>((resolve, reject) => {
          const instance = getWorker()
          if (!instance) {
            resolve(
              simulatePlan(plan, {
                ...options,
                trials: 1,
                includeDrivers: true,
                includeSupportedSpending: false,
                includeCashFlow: false,
              }),
            )
            return
          }
          const id = nextId
          nextId += 1
          pending.set(id, { resolve, reject })
          instance.postMessage({
            id,
            plan,
            scenario,
            options: {
              ...options,
              trials: 1,
              includeDrivers: true,
              includeSupportedSpending: false,
              includeCashFlow: false,
            },
          })
        })
        const drivers = driverSummary
        const supported =
          options?.includeSupportedSpending === false
            ? null
            : monteCarloSupportedSpending(plan, { trials: 200, seed: options?.seed })
        return {
          ...summary,
          key_drivers: drivers.key_drivers,
          supported_annual_spending: supported?.amount ?? summary.supported_annual_spending,
          supported_spending_above_bound: supported?.above_bound ?? summary.supported_spending_above_bound,
          supported_spending_bound: supported?.bound ?? summary.supported_spending_bound,
        }
      })
      .catch(() => fallback())
  }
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
