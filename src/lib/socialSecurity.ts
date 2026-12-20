/** Approximate benefit relative to the full retirement age of 67. */
const CLAIM_FACTORS: Record<number, number> = {
  62: 0.7,
  63: 0.75,
  64: 0.8,
  65: 0.8667,
  66: 0.9333,
  67: 1,
  68: 1.08,
  69: 1.16,
  70: 1.24,
}

export function socialSecurityFactor(claimAge: number): number {
  const age = Math.min(70, Math.max(62, Math.round(claimAge)))
  return CLAIM_FACTORS[age] ?? 1
}

export function rescaleSocialSecurityBenefit(
  amount: number,
  fromAge: number,
  toAge: number,
): number {
  const from = socialSecurityFactor(fromAge)
  if (from <= 0) return Math.max(0, amount)
  return Math.max(0, amount) * (socialSecurityFactor(toAge) / from)
}
