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

export interface PlanningMilestone {
  label: string
  year: number
  yearsAway: number
  text: string
}

function yearsPhrase(yearsAway: number): string {
  if (yearsAway <= 0) return 'this year'
  if (yearsAway === 1) return 'in 1 yr'
  return `in ${yearsAway} yrs`
}

export function planningMilestones(plan: Plan, today = new Date().toISOString().slice(0, 10)): PlanningMilestone[] {
  const currentYear = Number(today.slice(0, 4))
  const milestones: PlanningMilestone[] = []
  const seen = new Set<string>()
  const add = (label: string, year: number) => {
    const key = `${label}:${year}`
    if (seen.has(key) || year < currentYear) return
    seen.add(key)
    const yearsAway = year - currentYear
    milestones.push({
      label,
      year,
      yearsAway,
      text: `${label} ${year} (${yearsPhrase(yearsAway)})`,
    })
  }

  for (const member of plan.household.members) {
    if (member.role === 'dependent') continue
    const birthYear = member.birth_year ?? currentYear - member.current_age
    const rmdAge = rmdStartAge(birthYear)
    if (member.current_age < rmdAge) add('RMD begins', birthYear + rmdAge)
    if (member.current_age < 65) add('Medicare begins', birthYear + 65)
  }
  const primary = primaryMember(plan)
  const ss = plan.income_streams.find((stream) => stream.type === 'social_security')
  if (ss && primary) add('Social Security begins', currentYear + (ss.start_age - primary.current_age))
  return milestones.sort((a, b) => a.year - b.year || a.label.localeCompare(b.label))
}
