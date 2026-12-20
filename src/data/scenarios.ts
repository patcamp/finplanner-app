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
    id: 'scenario-save-more',
    name: 'Save $5k more',
    type: 'what_if',
    overrides: { savings_delta: 5000 },
  },
  {
    id: 'scenario-go-to-cash',
    name: 'Go to cash after a drop',
    type: 'behavioral',
    overrides: {
      sequence_stress_years: 1,
      sequence_stress_drawdown: 0.2,
      sequence_stress_return: 0,
    },
  },
]
