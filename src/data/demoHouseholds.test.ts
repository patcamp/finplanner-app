import { describe, expect, it } from 'vitest'
import { createDemoBookPlans, isDemonstrationPlan } from './demoHouseholds'

describe('demonstration book', () => {
  it('includes the Hale and Voss households plus three synthetic households', () => {
    const plans = createDemoBookPlans()
    expect(plans).toHaveLength(5)
    expect(plans.every((plan) => isDemonstrationPlan(plan))).toBe(true)
    expect(plans.map((plan) => plan.household.primary_client_name)).toEqual([
      'Jordan Hale',
      'David Voss',
      'Maya Chen',
      'Adaeze Okonkwo',
      'Helen Brennan',
    ])
  })
})
