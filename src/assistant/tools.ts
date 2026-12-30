import { z } from 'zod'
import { retirementSpending } from '../data/defaults'
import { applyScenario, clonePlan } from '../engine/scenarios'
import { simulatePlan, simulateScenario } from '../engine/simulate'
import type { Plan, Scenario } from '../types/plan'
import type { MemoryBook } from './memory'
import { searchMemory } from './memory'
import type { ToolDefinition } from './types'

const FAST = {
  trials: 200,
  includeDrivers: false,
  includeSupportedSpending: true,
  includeComparisons: false,
  includeCashFlow: true,
} as const

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  { name: 'get_plan_summary', description: 'Return funded share, spending, and supported spending from the plan engine.', parameters: { type: 'object', properties: {} } },
  { name: 'run_scenario', description: 'Run a what-if with optional retirement age, spending, Social Security age, Florida move, or Roth conversions.', parameters: { type: 'object', properties: {} } },
  { name: 'compare_scenarios', description: 'Compare the base plan with one saved scenario.', parameters: { type: 'object', properties: { scenarioId: { type: 'string' } } } },
  { name: 'explain_drivers', description: 'Return the ranked plan drivers.', parameters: { type: 'object', properties: {} } },
  { name: 'get_tax_year_detail', description: 'Return one projection year of tax detail.', parameters: { type: 'object', properties: { age: { type: 'number' } } } },
  { name: 'get_estate_summary', description: 'Return the estate summary from the plan engine.', parameters: { type: 'object', properties: {} } },
  { name: 'run_stress_test', description: 'Run one named stress case.', parameters: { type: 'object', properties: { scenarioId: { type: 'string' } } } },
  { name: 'save_scenario', description: 'Propose saving a what-if. The advisor must confirm before it is stored.', parameters: { type: 'object', properties: {} } },
  { name: 'read_memory', description: 'Read approved memory for this household.', parameters: { type: 'object', properties: { query: { type: 'string' } } } },
  { name: 'write_memory', description: 'Propose a memory. The advisor must approve it.', parameters: { type: 'object', properties: {} } },
]

const scenarioArgs = z.object({
  name: z.string().optional(),
  retirementAge: z.number().optional(),
  spending: z.number().optional(),
  socialSecurityAge: z.number().optional(),
  moveToFlorida: z.boolean().optional(),
  rothConversions: z.boolean().optional(),
  scenarioId: z.string().optional(),
  why: z.string().optional(),
})

export interface ToolContext {
  clientId: string
  plan: Plan
  memory: MemoryBook
}

export interface PendingWrite {
  kind: 'save_scenario' | 'write_memory'
  summary: string
  scenario?: Scenario
  memoryText?: string
  memoryKind?: 'goal' | 'worry' | 'family' | 'preference' | 'decision' | 'action' | 'scenario_note'
}

export interface ToolOutcome {
  result: unknown
  pending?: PendingWrite
}

function summaryOf(plan: Plan) {
  const result = simulatePlan(plan, FAST)
  return {
    source: 'computed by the plan engine',
    fundedPercent: Math.round(result.success_rate * 100),
    spendingGoal: Math.round(retirementSpending(plan)),
    supportedSpending: Math.round(result.supported_annual_spending),
    retirementAge: result.retirement_age,
  }
}

function scenarioFromArgs(args: z.infer<typeof scenarioArgs>): Scenario {
  return {
    id: `assistant-${Date.now()}`,
    name: args.name ?? 'Assistant what-if',
    type: 'what_if',
    overrides: {
      retirement_age: args.retirementAge,
      retirement_spending: args.spending,
      social_security_claim_age: args.socialSecurityAge,
      retirement_state: args.moveToFlorida ? 'fl' : undefined,
    },
  }
}

export function runTool(name: string, rawArgs: string, context: ToolContext): ToolOutcome {
  const parsedJson: unknown = rawArgs.trim() ? JSON.parse(rawArgs) : {}
  if (name === 'get_plan_summary') {
    return { result: summaryOf(context.plan) }
  }
  if (name === 'run_scenario') {
    const args = scenarioArgs.parse(parsedJson)
    const scenario = scenarioFromArgs(args)
    let applied = applyScenario(context.plan, scenario)
    if (args.moveToFlorida) applied = { ...applied, tax: { ...applied.tax, retirement_state: 'fl' } }
    if (args.rothConversions != null) {
      applied = { ...applied, roth_conversion: { ...applied.roth_conversion, enabled: args.rothConversions } }
    }
    const result = simulatePlan(applied, FAST)
    return {
      result: {
        source: 'computed by the plan engine',
        name: scenario.name,
        fundedPercent: Math.round(result.success_rate * 100),
        supportedSpending: Math.round(result.supported_annual_spending),
        retirementAge: result.retirement_age,
      },
    }
  }
  if (name === 'compare_scenarios') {
    const args = scenarioArgs.parse(parsedJson)
    const scenario = context.plan.scenarios.find((item) => item.id === args.scenarioId)
    if (!scenario) return { result: { error: 'That scenario is not on this plan.' } }
    const base = summaryOf(context.plan)
    const next = simulateScenario(context.plan, scenario, FAST)
    return {
      result: {
        source: 'computed by the plan engine',
        baseFundedPercent: base.fundedPercent,
        scenarioFundedPercent: Math.round(next.success_rate * 100),
      },
    }
  }
  if (name === 'explain_drivers') {
    const result = simulatePlan(context.plan, { ...FAST, trials: 1, includeDrivers: true })
    return {
      result: {
        source: 'computed by the plan engine',
        drivers: result.key_drivers.map((driver) => ({
          label: driver.label,
          impact: driver.impact,
          explanation: driver.explanation,
        })),
      },
    }
  }
  if (name === 'get_tax_year_detail') {
    const args = z.object({ age: z.number() }).parse(parsedJson)
    const result = simulatePlan(context.plan, FAST)
    const row = result.cash_flow.find((item) => item.age === args.age)
    if (!row) return { result: { error: 'That age is outside the projection.' } }
    return {
      result: {
        source: 'computed by the plan engine',
        age: row.age,
        agi: Math.round(row.agi),
        taxableIncome: Math.round(row.taxable_income),
        totalTax: Math.round(row.total_tax),
        stateTax: Math.round(row.state_tax),
        amt: Math.round(row.amt),
        marginalRate: row.marginal_rate,
      },
    }
  }
  if (name === 'get_estate_summary') {
    const result = simulatePlan(context.plan, FAST)
    return {
      result: {
        source: 'computed by the plan engine',
        heirsNet: Math.round(result.estate.heirsNet),
        totalTax: Math.round(result.estate.totalTax),
      },
    }
  }
  if (name === 'run_stress_test') {
    const args = scenarioArgs.parse(parsedJson)
    const scenario = context.plan.scenarios.find((item) => item.id === (args.scenarioId ?? 'scenario-crash-2008'))
    if (!scenario) return { result: { error: 'That stress case is not on this plan.' } }
    const result = simulateScenario(context.plan, scenario, FAST)
    return {
      result: {
        source: 'computed by the plan engine',
        name: scenario.name,
        fundedPercent: Math.round(result.success_rate * 100),
      },
    }
  }
  if (name === 'save_scenario') {
    const args = scenarioArgs.parse(parsedJson)
    const scenario = scenarioFromArgs(args)
    return {
      result: { pendingConfirm: true, name: scenario.name },
      pending: {
        kind: 'save_scenario',
        summary: `Save “${scenario.name}” as a what-if.`,
        scenario,
      },
    }
  }
  if (name === 'read_memory') {
    const args = z.object({ query: z.string().optional() }).parse(parsedJson)
    return { result: { items: searchMemory(context.memory, context.clientId, args.query ?? '') } }
  }
  if (name === 'write_memory') {
    const args = z.object({ text: z.string(), kind: z.enum(['goal', 'worry', 'family', 'preference', 'decision', 'action', 'scenario_note']).optional() }).parse(parsedJson)
    return {
      result: { pendingConfirm: true },
      pending: {
        kind: 'write_memory',
        summary: `Remember: ${args.text}`,
        memoryText: args.text,
        memoryKind: args.kind ?? 'preference',
      },
    }
  }
  return { result: { error: 'That tool is not available.' } }
}

export function applyConfirmedScenario(plan: Plan, scenario: Scenario): Plan {
  const next = clonePlan(plan)
  next.scenarios = [...next.scenarios.filter((item) => item.id !== scenario.id), scenario]
  return next
}
