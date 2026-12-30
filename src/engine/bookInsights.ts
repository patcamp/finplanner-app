import { portfolioValue, primaryMember } from '../data/defaults'
import { rmdStartAge } from '../tax/retirement'
import type { Plan } from '../types/plan'

export function attentionReasons(plan: Plan, successRate: number | null, today: string): string[] {
  const reasons: string[] = []
  if (successRate != null && successRate < 0.8) reasons.push('Under 80% funded')
  const primary = primaryMember(plan)
  const income = plan.income_streams.reduce((sum, stream) => sum + stream.annual_amount, 0)
  const cliff = plan.tax.filing_status === 'married_joint' ? 218_000 : 109_000
  if (primary && primary.current_age >= 63 && income >= cliff * 0.9) reasons.push('IRMAA cliff')
  if (primary) {
    const birthYear = primary.birth_year ?? new Date().getFullYear() - primary.current_age
    const start = rmdStartAge(birthYear)
    if (primary.current_age >= start - 2 && primary.current_age <= start + 1) reasons.push('RMD starting')
  }
  const investable = Math.max(1, portfolioValue(plan))
  const concentrated = plan.concentrated_positions.reduce((sum, item) => sum + item.market_value, 0)
  if (concentrated / investable > 0.15) reasons.push('Concentrated position')
  const meeting = plan.household.meeting_date
  if (meeting && meeting < today) reasons.push('Meeting overdue')
  return reasons
}

export function planningMilestones(plan: Plan): string[] {
  const milestones: string[] = []
  for (const member of plan.household.members) {
    const birthYear = member.birth_year ?? new Date().getFullYear() - member.current_age
    const rmdAge = rmdStartAge(birthYear)
    if (member.current_age < rmdAge) milestones.push(`${member.name}: RMD starts at ${rmdAge}`)
    if (member.current_age < 65) milestones.push(`${member.name}: Medicare at 65`)
  }
  const ss = plan.income_streams.find((stream) => stream.type === 'social_security')
  if (ss) milestones.push(`Social Security claiming at ${ss.start_age}`)
  return milestones
}
