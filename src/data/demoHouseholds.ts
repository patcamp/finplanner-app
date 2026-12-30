import { clonePlan } from '../engine/scenarios'
import { addDaysIso, todayIso } from '../lib/dates'
import type { Plan } from '../types/plan'
import { createHnwSamplePlan, createSamplePlan } from './defaults'

const DEMO_NOTE =
  'Demonstration household. All figures are synthetic and are not a real client record.'

function markDemo(plan: Plan, id: string, primary: string, partner: string | undefined, meeting: string): Plan {
  const next = clonePlan(plan)
  next.id = `plan-${id}`
  next.household.id = id
  next.household.primary_client_name = primary
  next.household.partner_name = partner
  next.household.meeting_date = meeting
  next.assumptions.notes = DEMO_NOTE
  next.updated_at = '2026-12-28T00:00:00.000Z'
  return next
}

export function createRsuCouplePlan(): Plan {
  const plan = markDemo(createSamplePlan(), 'hh-demo-chen', 'Maya Chen', 'Luis Chen', '2027-01-14')
  plan.household.members = [
    { name: 'Maya Chen', current_age: 36, retirement_age: 55, longevity_age: 95, birth_year: 1990, role: 'primary' },
    { name: 'Luis Chen', current_age: 37, retirement_age: 55, longevity_age: 95, birth_year: 1989, role: 'partner' },
  ]
  plan.accounts = [
    { id: 'acct-chen-cash', name: 'Cash reserve', type: 'cash', owner: 'joint', current_value: 180000 },
    { id: 'acct-chen-taxable', name: 'Taxable brokerage', type: 'taxable', owner: 'joint', current_value: 920000, cost_basis: 610000 },
    { id: 'acct-chen-401k', name: 'Maya 401(k)', type: 'traditional', owner: 'primary', current_value: 410000 },
    { id: 'acct-chen-roth', name: 'Roth IRAs', type: 'roth', owner: 'joint', current_value: 160000 },
  ]
  plan.concentrated_positions = [
    {
      id: 'conc-chen-rsu',
      name: 'Company RSUs',
      owner: 'primary',
      market_value: 1400000,
      cost_basis: 420000,
      diversify_years: 4,
      diversify_start_age: 36,
      in_estate: true,
      notes: 'Synthetic RSU position.',
    },
  ]
  plan.annual_savings = 120000
  plan.spending.baseline_annual = 180000
  plan.spending.retirement_baseline = 160000
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) {
    goal.annual_amount = 160000
    goal.start_age = 55
    goal.name = 'Keep the life we are building'
  }
  return plan
}

export function createLiquidityOwnerPlan(): Plan {
  const plan = markDemo(createHnwSamplePlan(), 'hh-demo-okonkwo', 'Adaeze Okonkwo', undefined, '2027-02-03')
  plan.household.members = [
    { name: 'Adaeze Okonkwo', current_age: 54, retirement_age: 60, longevity_age: 94, birth_year: 1972, role: 'primary' },
  ]
  plan.tax.filing_status = 'single'
  plan.businesses = [
    {
      id: 'biz-okonkwo',
      name: 'Okonkwo Instruments',
      owner: 'primary',
      market_value: 12000000,
      cost_basis: 2000000,
      annual_income: 640000,
      in_estate: true,
      notes: 'Synthetic pending liquidity event. Demonstration only.',
    },
  ]
  plan.annual_savings = 200000
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) {
    goal.annual_amount = 280000
    goal.start_age = 60
    goal.name = 'Keep the business sale from changing daily life'
  }
  return plan
}

export function createWidowIraPlan(): Plan {
  const plan = markDemo(createSamplePlan(), 'hh-demo-brennan', 'Helen Brennan', undefined, '2027-01-22')
  plan.household.members = [
    { name: 'Helen Brennan', current_age: 71, retirement_age: 71, longevity_age: 94, birth_year: 1955, role: 'primary' },
  ]
  plan.tax.filing_status = 'single'
  plan.accounts = [
    { id: 'acct-brennan-cash', name: 'Cash', type: 'cash', owner: 'primary', current_value: 90000 },
    { id: 'acct-brennan-taxable', name: 'Taxable account', type: 'taxable', owner: 'primary', current_value: 340000, cost_basis: 280000 },
    {
      id: 'acct-brennan-inherited',
      name: 'Inherited IRA',
      type: 'traditional',
      owner: 'primary',
      current_value: 780000,
      notes: 'Inherited IRA. Demonstration figures only.',
    },
    { id: 'acct-brennan-ira', name: 'Helen IRA', type: 'traditional', owner: 'primary', current_value: 260000 },
  ]
  plan.annual_savings = 0
  plan.spending.baseline_annual = 72000
  plan.spending.retirement_baseline = 72000
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  if (goal) {
    goal.annual_amount = 72000
    goal.start_age = 71
    goal.name = 'Keep the household steady'
  }
  return plan
}

export function createDemoBookPlans(today = todayIso()): Plan[] {
  const hale = createSamplePlan()
  const voss = createHnwSamplePlan()
  hale.assumptions.notes = DEMO_NOTE
  voss.assumptions.notes = DEMO_NOTE
  hale.household.meeting_date = addDaysIso(today, 7)
  voss.household.meeting_date = addDaysIso(today, 14)
  const chen = createRsuCouplePlan()
  const okonkwo = createLiquidityOwnerPlan()
  const brennan = createWidowIraPlan()
  chen.household.meeting_date = addDaysIso(today, 21)
  okonkwo.household.meeting_date = addDaysIso(today, 28)
  brennan.household.meeting_date = addDaysIso(today, -12)
  return [hale, voss, chen, okonkwo, brennan]
}

export function isDemonstrationPlan(plan: Plan): boolean {
  return plan.assumptions.notes.includes('Demonstration household')
}
