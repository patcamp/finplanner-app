import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeAnnualTax, emptyTaxInput } from './compute'

describe('tax properties', () => {
  it('does not reduce federal ordinary tax when wages rise', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400_000 }), fc.integer({ min: 1, max: 50_000 }), (wages: number, bump: number) => {
        const base = computeAnnualTax(emptyTaxInput({ filing: 'single', age: 45, wages }))
        const higher = computeAnnualTax(emptyTaxInput({ filing: 'single', age: 45, wages: wages + bump }))
        expect(higher.federalOrdinary).toBeGreaterThanOrEqual(base.federalOrdinary - 0.01)
        expect(higher.marginalOrdinaryRate).toBeGreaterThanOrEqual(0.1)
        expect(higher.marginalOrdinaryRate).toBeLessThanOrEqual(0.37)
      }),
      { numRuns: 40 },
    )
  })
})
