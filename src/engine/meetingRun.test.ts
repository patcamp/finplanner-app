import { describe, expect, it } from 'vitest'
import { createDemoBookPlans } from '../data/demoHouseholds'
import { simulatePlan } from './simulate'
import { MEETING_BASE_OPTIONS, MEETING_SPENDING_OPTIONS, meetingFiguresFromPlan } from './meetingRun'

describe('meeting figures', () => {
  it('matches the plan headline funded share and supported spending for every demo household', () => {
    for (const plan of createDemoBookPlans()) {
      const figures = meetingFiguresFromPlan(plan)
      const headline = simulatePlan(plan, MEETING_BASE_OPTIONS)
      const spending = simulatePlan(plan, MEETING_SPENDING_OPTIONS)
      expect(figures.successRate).toBe(headline.success_rate)
      expect(figures.supportedSpending).toBe(spending.supported_annual_spending)
    }
  }, 120_000)
})
