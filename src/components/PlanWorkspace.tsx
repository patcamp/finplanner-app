import { useEffect, useMemo, useState } from 'react'
import {
  REAL_RETURN_EXPLANATION,
  householdLabel,
  portfolioValue,
  primaryMember,
  retirementGoal,
  retirementSpending,
} from '../data/defaults'
import { BEHAVIORAL_SCENARIO_IDS, COMPARISON_SCENARIO_IDS } from '../data/scenarios'
import { simulatePlanAsync } from '../engine/simulateClient'
import { findScenario } from '../engine/scenarios'
import { supportedSpendingLabel } from '../lib/copy'
import { formatMoney, formatMoneyExact, formatPercent } from '../lib/format'
import {
  resetAssumptions,
  saveNamedScenario,
  setAnnualSavings,
  setAssumption,
  setPortfolio,
  setRetirementAge,
  setRetirementSpending,
  setSurvivorSpending,
} from '../state/planUpdates'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'
import { NumberField } from './NumberField'

type WorkspaceTab = 'projection' | 'cashflow' | 'scenarios' | 'behavior'

interface PlanWorkspaceProps {
  plan: Plan
  result: ResultSummary | null
  pending: boolean
  onPlanChange: (plan: Plan) => void
  onPresent: () => void
  onReport: () => void
}

const LIVE_OPTIONS = { includeDrivers: false } as const

export function PlanWorkspace({
  plan,
  result,
  pending,
  onPlanChange,
  onPresent,
  onReport,
}: PlanWorkspaceProps) {
  const [tab, setTab] = useState<WorkspaceTab>('projection')
  const [scenarioResults, setScenarioResults] = useState<Record<string, ResultSummary>>({})
  const [behaviorId, setBehaviorId] = useState<string>(BEHAVIORAL_SCENARIO_IDS[0])
  const member = primaryMember(plan)
  const goal = retirementGoal(plan)
  const spending = retirementSpending(plan)

  useEffect(() => {
    if (tab !== 'scenarios' && tab !== 'behavior') return
    let cancelled = false
    const ids =
      tab === 'behavior'
        ? ['scenario-base', ...BEHAVIORAL_SCENARIO_IDS]
        : ['scenario-base', ...COMPARISON_SCENARIO_IDS, ...plan.scenarios.filter((item) => item.type === 'what_if' && !COMPARISON_SCENARIO_IDS.includes(item.id as typeof COMPARISON_SCENARIO_IDS[number])).map((item) => item.id)]

    Promise.all(
      ids.map(async (id) => {
        const scenario = findScenario(plan, id)
        const summary = await simulatePlanAsync(plan, LIVE_OPTIONS, scenario)
        return [id, summary] as const
      }),
    ).then((entries) => {
      if (!cancelled) setScenarioResults(Object.fromEntries(entries))
    })

    return () => {
      cancelled = true
    }
  }, [plan, tab])

  const comparisonRows = useMemo(() => {
    const ids = [
      'scenario-base',
      ...COMPARISON_SCENARIO_IDS,
      ...plan.scenarios
        .filter(
          (scenario) =>
            scenario.type === 'what_if' &&
            !COMPARISON_SCENARIO_IDS.includes(
              scenario.id as (typeof COMPARISON_SCENARIO_IDS)[number],
            ),
        )
        .map((scenario) => scenario.id),
    ]
    return ids.map((id) => ({
      scenario: findScenario(plan, id),
      result: scenarioResults[id],
    }))
  }, [plan, scenarioResults])

  const baseResult = scenarioResults['scenario-base'] ?? result
  const baseComparison = baseResult
  const behaviorScenario = findScenario(plan, behaviorId)
  const behaviorResult = scenarioResults[behaviorId]

  if (!result) {
    return <div className="workspace workspace--loading">Preparing the plan…</div>
  }

  return (
    <div className="workspace">
      <div className="workspace__bar">
        <div>
          <p className="eyebrow">{householdLabel(plan)}</p>
          <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
        </div>
        <div className="workspace__tabs" role="tablist">
          {(
            [
              ['projection', 'Projection'],
              ['cashflow', 'Cash flow'],
              ['scenarios', 'Scenarios'],
              ['behavior', 'Behavior'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`tab${tab === id ? ' is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="workspace__actions">
          <button type="button" className="ghost-button" onClick={onReport}>
            Report
          </button>
          <button type="button" className="solid-button" onClick={onPresent}>
            Present
          </button>
        </div>
      </div>

      <div className="workspace__body">
        <aside className="workspace__rail">
          <NumberField
            compact
            id="rail-portfolio"
            label="Portfolio"
            value={Math.round(portfolioValue(plan))}
            min={0}
            step={10000}
            sliderMax={Math.max(3_000_000, portfolioValue(plan) * 1.25)}
            prefix="$"
            onChange={(value) => onPlanChange(setPortfolio(plan, value))}
          />
          <NumberField
            compact
            id="rail-savings"
            label="Annual savings"
            value={plan.annual_savings}
            min={0}
            step={1000}
            sliderMax={150000}
            prefix="$"
            onChange={(value) => onPlanChange(setAnnualSavings(plan, value))}
          />
          <NumberField
            compact
            id="rail-spending"
            label="Retirement spending"
            value={spending}
            min={0}
            step={1000}
            sliderMax={300000}
            prefix="$"
            onChange={(value) => onPlanChange(setRetirementSpending(plan, value))}
          />
          <NumberField
            compact
            id="rail-retire"
            label="Retirement age"
            value={member.retirement_age ?? 65}
            min={member.current_age}
            max={80}
            step={1}
            onChange={(value) => onPlanChange(setRetirementAge(plan, value))}
          />
          <NumberField
            compact
            id="rail-survivor"
            label="Spending after first death"
            value={plan.spending.survivor_spending_percent}
            min={0.4}
            max={1}
            step={0.01}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setSurvivorSpending(plan, value))}
          />
          <NumberField
            compact
            id="rail-return"
            label="Illustrative real return"
            value={plan.assumptions.real_return}
            min={0}
            max={0.1}
            step={0.001}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setAssumption(plan, 'real_return', value))}
          />
          <NumberField
            compact
            id="rail-vol"
            label="Volatility"
            value={plan.assumptions.volatility}
            min={0.04}
            max={0.25}
            step={0.005}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setAssumption(plan, 'volatility', value))}
          />
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(resetAssumptions(plan))}
          >
            Reset illustrative assumptions
          </button>
          <p className="rail-note">
            Today&apos;s dollars, before tax. {pending ? 'Updating…' : '1,000 seeded paths.'}
          </p>
        </aside>

        <section className="workspace__main">
          {tab === 'projection' ? (
            <>
              <p className="eyebrow">Base plan · Before tax</p>
              <h2 className="headline">{result.primary_outcome}</h2>
              <div className="headline-metrics">
                <div>
                  <p className="eyebrow">Supported spending</p>
                  <p className="metric">
                    {supportedSpendingLabel(
                      result.supported_annual_spending,
                      result.supported_spending_above_bound,
                      result.supported_spending_bound,
                    )}
                    <span> / year</span>
                  </p>
                </div>
                <div>
                  <p className="eyebrow">Spending goal</p>
                  <p className="metric metric--secondary">
                    {formatMoney(result.goal_annual_spending)}
                    <span> / year</span>
                  </p>
                </div>
              </div>
              <p className="support-copy">{result.success_range}</p>
              <FanChart
                bands={result.confidence_band}
                trajectory={result.trajectory}
                retirementAge={result.retirement_age}
                compact
              />
              <p className="assumption-note">{REAL_RETURN_EXPLANATION}</p>
            </>
          ) : null}

          {tab === 'cashflow' ? (
            <div className="cashflow">
              <h2>Yearly cash flow in today&apos;s dollars</h2>
              <p className="lede">
                Straight-line path. Before retirement, salary is shown for context and the
                portfolio receives the annual savings amount. After retirement, remaining
                salary and other income offset spending. Survivor years keep the larger
                Social Security benefit.
              </p>
              <div className="table-scroll">
                <table className="data-table data-table--dense">
                  <thead>
                    <tr>
                      <th>Age</th>
                      <th>Salary</th>
                      <th>Social Security</th>
                      <th>Pension</th>
                      <th>Other</th>
                      <th>Spending</th>
                      <th>Goals</th>
                      <th>Withdrawal</th>
                      <th>Ending balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.cash_flow.map((row) => (
                      <tr key={row.age} className={row.survivor ? 'is-survivor' : undefined}>
                        <td>
                          {row.age}
                          {row.survivor ? ' · survivor' : ''}
                        </td>
                        <td>{formatMoneyExact(row.salary)}</td>
                        <td>{formatMoneyExact(row.social_security)}</td>
                        <td>{formatMoneyExact(row.pension)}</td>
                        <td>{formatMoneyExact(row.other_income)}</td>
                        <td>{formatMoneyExact(row.living_spending)}</td>
                        <td>{formatMoneyExact(row.goal_outflows)}</td>
                        <td>{formatMoneyExact(row.portfolio_withdrawal)}</td>
                        <td>{formatMoneyExact(row.ending_balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'scenarios' ? (
            <div className="scenarios">
              <div className="panel__heading-row">
                <h2>Compare with the base plan</h2>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => {
                    const name = window.prompt('Name this scenario', 'Saved what-if')
                    if (name) onPlanChange(saveNamedScenario(plan, name))
                  }}
                >
                  Save current as scenario
                </button>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>Funded share</th>
                    <th>Vs base</th>
                    <th>Supported spending</th>
                    <th>Median ending wealth</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(({ scenario, result: row }) => (
                    <tr key={scenario.id}>
                      <td>{scenario.name}</td>
                      <td>{row ? `${Math.round(row.success_rate * 100)}%` : '…'}</td>
                      <td>
                        {row && baseComparison
                          ? `${row.success_rate - baseComparison.success_rate >= 0 ? '+' : ''}${Math.round((row.success_rate - baseComparison.success_rate) * 100)} pts`
                          : '…'}
                      </td>
                      <td>
                        {row
                          ? supportedSpendingLabel(
                              row.supported_annual_spending,
                              row.supported_spending_above_bound,
                              row.supported_spending_bound,
                            )
                          : '…'}
                      </td>
                      <td>{row ? formatMoney(row.median_ending_value) : '…'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {tab === 'behavior' ? (
            <div className="behavior">
              <div className="workspace__tabs">
                {BEHAVIORAL_SCENARIO_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`tab${behaviorId === id ? ' is-active' : ''}`}
                    onClick={() => setBehaviorId(id)}
                  >
                    {findScenario(plan, id).name}
                  </button>
                ))}
              </div>
              <h2>{behaviorScenario.name}</h2>
              {behaviorResult && baseResult ? (
                <>
                  <div className="compare-grid">
                    <div>
                      <p className="eyebrow">Base funded share</p>
                      <p className="compare-range">{Math.round(baseResult.success_rate * 100)}%</p>
                    </div>
                    <div>
                      <p className="eyebrow">This case</p>
                      <p className="compare-range">
                        {Math.round(behaviorResult.success_rate * 100)}%
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Supported spending</p>
                      <p className="compare-range">
                        {formatMoney(baseResult.supported_annual_spending)} →{' '}
                        {formatMoney(behaviorResult.supported_annual_spending)}
                      </p>
                    </div>
                  </div>
                  <FanChart
                    bands={baseResult.confidence_band}
                    trajectory={baseResult.trajectory}
                    retirementAge={baseResult.retirement_age}
                    overlay={{
                      label: behaviorScenario.name,
                      bands: behaviorResult.confidence_band,
                    }}
                    compact
                  />
                  <p className="assumption-note">
                    {behaviorResult.behavioral_delta?.summary ??
                      'The stressed median is overlaid on the base range.'}
                  </p>
                </>
              ) : (
                <p>Comparing paths…</p>
              )}
            </div>
          ) : null}

          {tab === 'projection' ? (
            <p className="rail-note">
              Real return {formatPercent(plan.assumptions.real_return)} · Inflation{' '}
              {formatPercent(plan.assumptions.inflation)} · Plan through age{' '}
              {result.planning_horizon_age}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  )
}
