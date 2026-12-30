import { UNIFORM_LIFETIME } from '../data/taxTables'

/** SECURE 2.0: RMD age 73 if born 1951-1959, age 75 if born 1960 or later. */
export function rmdStartAge(birthYear: number): 73 | 75 {
  return birthYear >= 1960 ? 75 : 73
}

export function uniformLifetimeDivisor(age: number): number {
  const rounded = Math.min(100, Math.max(72, Math.round(age)))
  return UNIFORM_LIFETIME[rounded] ?? 6.4
}

/**
 * Joint Life and Last Survivor Table, simplified planning approximation.
 * IRS Pub. 590-B Table II applies when the sole beneficiary spouse is more than
 * 10 years younger. This approximation lengthens the Uniform Lifetime divisor
 * by the age gap beyond 10 years, capped so the divisor stays usable.
 */
export function jointLifeDivisor(ownerAge: number, spouseAge: number): number {
  const gap = Math.round(ownerAge) - Math.round(spouseAge)
  const base = uniformLifetimeDivisor(ownerAge)
  if (gap <= 10) return base
  return base + (gap - 10) * 0.8
}

export function requiredMinimumDistribution(
  traditionalBalance: number,
  ownerAge: number,
  birthYear: number,
  spouseAge?: number,
): number {
  if (ownerAge < rmdStartAge(birthYear)) return 0
  const divisor =
    spouseAge != null && ownerAge - spouseAge > 10
      ? jointLifeDivisor(ownerAge, spouseAge)
      : uniformLifetimeDivisor(ownerAge)
  if (divisor <= 0) return 0
  return Math.max(0, traditionalBalance) / divisor
}
