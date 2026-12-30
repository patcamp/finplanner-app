import { describe, expect, it } from 'vitest'
import { createDemoBookPlans } from '../data/demoHouseholds'
import { formatShortDate } from '../lib/dates'
import { fundedDistribution } from './meetingRun'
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
    expect(planningMilestones(plans[1], '2026-12-30').some((item) => item.text.includes('Medicare begins'))).toBe(true)
  })

  it('counts funded status only after every household has a plan headline', () => {
    const pending = fundedDistribution([0.92, null, 0.54, 1, 1])
    expect(pending.pending).toBe(1)
    expect(pending.onTrack + pending.watch + pending.attention).toBe(4)

    const ready = fundedDistribution([0.54, 0.92, 0.99, 1, 1])
    expect(ready).toEqual({ onTrack: 4, watch: 0, attention: 1, pending: 0 })
    expect(ready.onTrack + ready.watch + ready.attention).toBe(5)
  })

  it('dates milestones, sorts them, and keeps one upcoming item per kind', () => {
    const plans = createDemoBookPlans('2026-12-30')
    const voss = planningMilestones(plans[1], '2026-12-30')
    expect(voss[0]?.text).toMatch(/begins 20\d\d \(in \d+ yrs\)|begins 20\d\d \(this year\)|begins 20\d\d \(in 1 yr\)/)
    expect(voss.map((item) => item.year)).toEqual([...voss.map((item) => item.year)].sort((a, b) => a - b))
    expect(new Set(voss.map((item) => `${item.label}:${item.year}`)).size).toBe(voss.length)
  })
})
