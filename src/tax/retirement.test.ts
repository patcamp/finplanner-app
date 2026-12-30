import { describe, expect, it } from 'vitest'
import { jointLifeDivisor, requiredMinimumDistribution, rmdStartAge } from './retirement'

describe('retirement rules', () => {
  it('uses SECURE 2.0 starting ages', () => {
    expect(rmdStartAge(1955)).toBe(73)
    expect(rmdStartAge(1960)).toBe(75)
  })

  it('lengthens the divisor when the spouse is more than 10 years younger', () => {
    expect(jointLifeDivisor(75, 60)).toBeGreaterThan(jointLifeDivisor(75, 70))
    expect(requiredMinimumDistribution(1_000_000, 75, 1950, 60)).toBeLessThan(
      requiredMinimumDistribution(1_000_000, 75, 1950),
    )
  })
})
