import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import { clearSimulationCache, readSimulationCache, simulationCacheKey, writeSimulationCache } from './simulationCache'
import type { ResultSummary } from '../types/result'

describe('simulation cache', () => {
  it('returns the same result for the same plan hash and options', () => {
    clearSimulationCache()
    const plan = createSamplePlan()
    const key = simulationCacheKey(plan, undefined, { includeDrivers: false })
    const result = { success_rate: 0.91 } as ResultSummary
    writeSimulationCache(key, result)
    expect(readSimulationCache(key)).toBe(result)
    expect(readSimulationCache(simulationCacheKey(plan, undefined, { includeDrivers: true }))).toBeUndefined()
  })
})
