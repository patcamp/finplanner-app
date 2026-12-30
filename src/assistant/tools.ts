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
  { name: 'get_supported_spending', description: 'Return supported annual spending and the spending goal from the plan engine.', parameters: { type: 'object', properties: {} } },
  { name: 'run_earlier_retirement', description: 'Recompute the plan if retirement starts earlier. Optional retirementAge. Defaults to two years earlier.', parameters: { type: 'object', properties: { retirementAge: { type: 'number' } } } },
  { name: 'run_large_purchase', description: 'Recompute the plan with a one-time purchase. Optional amount and age. Defaults to a $1,000,000 purchase at retirement.', parameters: { type: 'object', properties: { amount: { type: 'number' }, age: { type: 'number' } } } },
  { name: 'run_market_decline', description: 'Recompute the plan after a market decline in the first year. Optional drawdown from 0 to 1. Defaults to 25%.', parameters: { type: 'object', properties: { drawdown: { type: 'number' } } } },
  { name: 'get_plan_risks', description: 'Return the plan risks computed by the engine: funded share, high-impact drivers, and a first-year market decline.', parameters: { type: 'object', properties: {} } },
  { name: 'build_combined_what_if', description: 'Build one what-if that can combine retirement age, a purchase, a market decline, and a conservative return. Figures come from the engine.', parameters: { type: 'object', properties: { retirementAge: { type: 'number' }, purchaseAmount: { type: 'number' }, drawdown: { type: 'number' }, conservative: { type: 'boolean' } } } },
  { name: 'build_meeting_brief', description: 'Return a meeting brief with the top risks, the most sensitive assumptions, and talking points, all from engine figures.', parameters: { type: 'object', properties: {} } },
  { name: 'compare_conservative', description: 'Compare the current plan with a more conservative return assumption, using the engine.', parameters: { type: 'object', properties: {} } },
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

function scenarioResult(plan: Plan, scenario: Scenario) {
  const base = summaryOf(plan)
  const result = simulateScenario(plan, scenario, FAST)
  return {
    source: 'computed by the plan engine',
    name: scenario.name,
    baseFundedPercent: base.fundedPercent,
    fundedPercent: Math.round(result.success_rate * 100),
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
  if (name === 'get_supported_spending') {
    const result = simulatePlan(context.plan, FAST)
    return {
      result: {
        source: 'computed by the plan engine',
        supportedSpending: Math.round(result.supported_annual_spending),
        spendingGoal: Math.round(retirementSpending(context.plan)),
        aboveBound: result.supported_spending_above_bound,
        fundedPercent: Math.round(result.success_rate * 100),
      },
    }
  }
  if (name === 'run_earlier_retirement') {
    const args = z.object({ retirementAge: z.number().optional() }).parse(parsedJson)
    const current = context.plan.household.members.find((member) => member.role === 'primary')
    const retirementAge = args.retirementAge ?? Math.max(current?.current_age ?? 0, (current?.retirement_age ?? 65) - 2)
    return {
      result: scenarioResult(context.plan, {
        id: 'assistant-earlier-retirement',
        name: `Retire at ${retirementAge}`,
        type: 'what_if',
        overrides: { retirement_age: retirementAge },
      }),
    }
  }
  if (name === 'run_large_purchase') {
    const args = z.object({ amount: z.number().optional(), age: z.number().optional() }).parse(parsedJson)
    const amount = args.amount ?? 1_000_000
    return {
      result: scenarioResult(context.plan, {
        id: 'assistant-large-purchase',
        name: `Purchase of ${Math.round(amount)}`,
        type: 'what_if',
        overrides: { purchase_amount: amount, purchase_age: args.age },
      }),
    }
  }
  if (name === 'run_market_decline') {
    const args = z.object({ drawdown: z.number().min(0).max(1).optional() }).parse(parsedJson)
    const drawdown = args.drawdown ?? 0.25
    return {
      result: scenarioResult(context.plan, {
        id: 'assistant-market-decline',
        name: `${Math.round(drawdown * 100)}% market decline`,
        type: 'what_if',
        overrides: { opening_drawdown: drawdown },
      }),
    }
  }
  if (name === 'get_plan_risks') {
    const result = simulatePlan(context.plan, { ...FAST, trials: 1, includeDrivers: true, includeSupportedSpending: false })
    const decline = scenarioResult(context.plan, {
      id: 'assistant-market-decline',
      name: '25% market decline',
      type: 'what_if',
      overrides: { opening_drawdown: 0.25 },
    })
    return {
      result: {
        source: 'computed by the plan engine',
        fundedPercent: Math.round(simulatePlan(context.plan, { ...FAST, includeSupportedSpending: false }).success_rate * 100),
        declineFundedPercent: decline.fundedPercent,
        risks: result.key_drivers
          .filter((driver) => driver.impact === 'high' || driver.impact === 'medium')
          .map((driver) => ({
            label: driver.label,
            impact: driver.impact,
            explanation: driver.explanation,
          })),
      },
    }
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
  if (name === 'build_combined_what_if') {
    const args = z
      .object({
        retirementAge: z.number().optional(),
        purchaseAmount: z.number().optional(),
        drawdown: z.number().optional(),
        conservative: z.boolean().optional(),
      })
      .parse(parsedJson)
    const scenario: Scenario = {
      id: `assistant-combined-${Date.now()}`,
      name: 'Combined what-if',
      type: 'what_if',
      overrides: {
        retirement_age: args.retirementAge,
        purchase_amount: args.purchaseAmount,
        opening_drawdown: args.drawdown,
        real_return: args.conservative ? 0.03 : undefined,
      },
    }
    const result = scenarioResult(context.plan, scenario)
    return {
      result: { ...result, pendingConfirm: true },
      pending: {
        kind: 'save_scenario',
        summary: `Open “${scenario.name}” in the comparison view.`,
        scenario,
      },
    }
  }
  if (name === 'compare_conservative') {
    const scenario: Scenario = {
      id: 'assistant-conservative',
      name: 'More conservative returns',
      type: 'what_if',
      overrides: { real_return: 0.03, volatility: 0.1 },
    }
    return { result: scenarioResult(context.plan, scenario) }
  }
  if (name === 'build_meeting_brief') {
    const summary = summaryOf(context.plan)
    const driven = simulatePlan(context.plan, { ...FAST, trials: 1, includeDrivers: true, includeSupportedSpending: false })
    const risks = runTool('get_plan_risks', '{}', context).result as {
      risks: Array<{ label: string; explanation: string }>
      declineFundedPercent: number
      fundedPercent: number
    }
    const sensitive = driven.key_drivers.slice(0, 3).map((driver) => ({
      label: driver.label,
      impact: driver.impact,
      explanation: driver.explanation,
    }))
    return {
      result: {
        source: 'computed by the plan engine',
        fundedPercent: summary.fundedPercent,
        supportedSpending: summary.supportedSpending,
        spendingGoal: summary.spendingGoal,
        risks: risks.risks.slice(0, 3),
        declineFundedPercent: risks.declineFundedPercent,
        sensitiveAssumptions: sensitive,
        talkingPoints: [
          `The plan is funded in ${summary.fundedPercent}% of paths.`,
          `Supported spending is $${summary.supportedSpending} against a $${summary.spendingGoal} goal.`,
          `A 25% first-year decline leaves the plan funded in ${risks.declineFundedPercent}% of paths.`,
        ],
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
