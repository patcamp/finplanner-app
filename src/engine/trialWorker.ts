import { runTrialSlice } from './simulate'

export interface TrialSliceRequest {
  plan: Parameters<typeof runTrialSlice>[0]
  trials: number
  seed: number
  start: number
  count: number
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<TrialSliceRequest>) => void) | null
  postMessage: (message: unknown) => void
}

workerScope.onmessage = (event: MessageEvent<TrialSliceRequest>) => {
  const { plan, trials, seed, start, count } = event.data
  workerScope.postMessage(runTrialSlice(plan, trials, seed, start, count))
}
