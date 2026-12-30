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
  {
    id: 'scenario-crash-2008',
    name: '2008-style crash at retirement',
    type: 'behavioral',
    overrides: { behavioral_case: 'crash_2008' },
  },
  {
    id: 'scenario-inflation-1970s',
    name: '1970s-style inflation',
    type: 'behavioral',
    overrides: { behavioral_case: 'inflation_1970s' },
  },
  {
    id: 'scenario-ltc',
    name: 'Long-term care event',
    type: 'behavioral',
    overrides: { behavioral_case: 'long_term_care' },
  },
  {
    id: 'scenario-early-death-primary',
    name: 'Early death of the primary client',
    type: 'behavioral',
    overrides: { behavioral_case: 'early_death_primary' },
  },
  {
    id: 'scenario-early-death-spouse',
    name: 'Early death of the spouse',
    type: 'behavioral',
    overrides: { behavioral_case: 'early_death_spouse' },
  },
  {
    id: 'scenario-stock-drawdown',
    name: 'Concentrated stock falls 50%',
    type: 'behavioral',
    overrides: { behavioral_case: 'concentrated_drawdown' },
  },
  {
    id: 'scenario-move-florida',
    name: 'Move to Florida at retirement',
    type: 'what_if',
    overrides: {},
  },
  {
    id: 'scenario-retire-58',
    name: 'Retire at 58',
    type: 'what_if',
    overrides: { retirement_age: 58 },
  },
  {
    id: 'scenario-vacation-home',
    name: 'Buy a $1M vacation home',
    type: 'what_if',
    overrides: { purchase_amount: 1_000_000 },
  },
  {
    id: 'scenario-drop-25',
    name: '25% market drop in year 1',
    type: 'what_if',
    overrides: { opening_drawdown: 0.25 },
  },
  {
    id: 'scenario-conservative',
    name: 'Conservative returns',
    type: 'what_if',
    overrides: { real_return: 0.03, volatility: 0.1 },
  },
  {
    id: 'scenario-roth-off',
    name: 'No Roth conversions',
    type: 'what_if',
    overrides: { roth_conversion_enabled: false },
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

export const COMPARISON_PICKER_IDS = [
  'scenario-base',
  'scenario-retire-58',
  'scenario-retire-earlier',
  'scenario-vacation-home',
  'scenario-drop-25',
  'scenario-conservative',
  'scenario-ss-70',
  'scenario-roth-off',
] as const

export const BEHAVIORAL_SCENARIO_IDS = [
  'scenario-go-to-cash',
  'scenario-downturn',
] as const

export const STRESS_SCENARIO_IDS = [
  'scenario-go-to-cash',
  'scenario-downturn',
  'scenario-crash-2008',
  'scenario-inflation-1970s',
  'scenario-ltc',
  'scenario-early-death-primary',
  'scenario-early-death-spouse',
  'scenario-stock-drawdown',
  'scenario-move-florida',
] as const
