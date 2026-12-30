import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { simulatePlan, type SimulationOptions } from './simulate'
import type { SimulationRequest } from './worker'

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

let bookWorker: Worker | null = null
let bookRequestId = 1
const bookPending = new Map<number, { resolve: (result: ResultSummary) => void; reject: (error: Error) => void }>()

function getBookWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (bookWorker) return bookWorker
  try {
    bookWorker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    bookWorker.onmessage = (event: MessageEvent<{ id: number; result: ResultSummary }>) => {
      const entry = bookPending.get(event.data.id)
      if (!entry) return
      bookPending.delete(event.data.id)
      entry.resolve(event.data.result)
    }
    bookWorker.onerror = () => {
      for (const entry of bookPending.values()) entry.reject(new Error('Book simulation failed'))
      bookPending.clear()
      bookWorker = null
    }
    return bookWorker
  } catch {
    return null
  }
}

export function stopBookSimulations() {
  bookWorker?.terminate()
  bookWorker = null
  for (const entry of bookPending.values()) entry.reject(new Error('Book simulation stopped'))
  bookPending.clear()
}

function simulateOnBookWorker(plan: Plan, options: SimulationOptions): Promise<ResultSummary> {
  const instance = getBookWorker()
  if (!instance) return Promise.resolve(simulatePlan(plan, options))
  const id = bookRequestId
  bookRequestId += 1
  const request: SimulationRequest = { id, plan, options }
  return new Promise<ResultSummary>((resolve, reject) => {
    bookPending.set(id, { resolve, reject })
    instance.postMessage(request)
  }).catch((error: unknown): ResultSummary => {
    if (error instanceof Error && error.message === 'Book simulation stopped') throw error
    return simulatePlan(plan, options)
  })
}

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
  const headline = await simulateOnBookWorker(plan, MEETING_BASE_OPTIONS)
  const spending = await simulateOnBookWorker(plan, MEETING_SPENDING_OPTIONS)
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

export function fundedDistribution(rates: Array<number | null | undefined>): {
  onTrack: number
  watch: number
  attention: number
  pending: number
} {
  const distribution = { onTrack: 0, watch: 0, attention: 0, pending: 0 }
  for (const rate of rates) {
    if (rate == null) {
      distribution.pending += 1
      continue
    }
    const status = fundedStatus(rate)
    if (status === 'On track') distribution.onTrack += 1
    else if (status === 'Watch') distribution.watch += 1
    else distribution.attention += 1
  }
  return distribution
}
