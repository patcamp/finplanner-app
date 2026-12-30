import { describe, expect, it } from 'vitest'
import { createDemoBookPlans } from '../data/demoHouseholds'
import { formatShortDate } from '../lib/dates'
import { attentionReasons, planningMilestones } from './bookInsights'

describe('book insights', () => {
  it('places demonstration meetings relative to a fixed today and formats them', () => {
    const plans = createDemoBookPlans('2026-12-30')
    expect(plans.map((plan) => plan.household.meeting_date)).toEqual([
      '2027-01-06',
      '2027-01-13',
      '2027-01-20',
      '2027-01-27',
      '2026-12-18',
    ])
    expect(formatShortDate('2027-01-14')).toBe('Jan 14, 2027')
    expect(attentionReasons(plans[4], 0.7, '2026-12-30')).toContain('Meeting overdue')
    expect(attentionReasons(plans[4], 0.7, '2026-12-30')).toContain('Under 80% funded')
    expect(planningMilestones(plans[1]).some((item) => item.includes('Medicare'))).toBe(true)
  })
})
