import type { Scenario } from '../types/plan'

export const DEFAULT_SCENARIOS: Scenario[] = [
  {
    id: 'scenario-base',
    name: 'Base plan',
    type: 'base',
    overrides: {},
  },
  {
    id: 'scenario-spend-more',
    name: 'Spend $10k more',
    type: 'what_if',
    overrides: { spending_delta: 10000 },
  },
  {
    id: 'scenario-spend-less',
    name: 'Spend $10k less',
    type: 'what_if',
    overrides: { spending_delta: -10000 },
  },
  {
    id: 'scenario-retire-later',
    name: 'Retire 2 years later',
    type: 'what_if',
    overrides: { retirement_age_delta: 2 },
  },
  {
    id: 'scenario-retire-earlier',
    name: 'Retire 2 years earlier',
    type: 'what_if',
    overrides: { retirement_age_delta: -2 },
  },
  {
    id: 'scenario-ss-62',
    name: 'Social Security at 62',
    type: 'what_if',
    overrides: { social_security_claim_age: 62 },
  },
  {
    id: 'scenario-ss-67',
    name: 'Social Security at 67',
    type: 'what_if',
    overrides: { social_security_claim_age: 67 },
  },
  {
    id: 'scenario-ss-70',
    name: 'Social Security at 70',
    type: 'what_if',
    overrides: { social_security_claim_age: 70 },
  },
  {
    id: 'scenario-go-to-cash',
    name: 'Move to cash after a drop',
    type: 'behavioral',
    overrides: {
      behavioral_case: 'cash_after_drop',
      sequence_stress_years: 1,
      sequence_stress_drawdown: 0.2,
      sequence_stress_return: 0,
    },
  },
  {
    id: 'scenario-downturn',
    name: 'Retire into a downturn',
    type: 'behavioral',
    overrides: {
      behavioral_case: 'retirement_downturn',
    },
  },
]

export const COMPARISON_SCENARIO_IDS = [
  'scenario-spend-more',
  'scenario-spend-less',
  'scenario-retire-earlier',
  'scenario-retire-later',
  'scenario-ss-62',
  'scenario-ss-67',
  'scenario-ss-70',
] as const

export const BEHAVIORAL_SCENARIO_IDS = [
  'scenario-go-to-cash',
  'scenario-downturn',
] as const
