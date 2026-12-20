import { useEffect, useState } from 'react'
import {
  ILLUSTRATIVE_ASSUMPTIONS_NOTE,
  householdLabel,
  retirementGoal,
} from '../data/defaults'
import { COMPARISON_SCENARIO_IDS } from '../data/scenarios'
import { simulatePlanAsync } from '../engine/simulateClient'
import { findScenario } from '../engine/scenarios'
import { supportedSpendingLabel } from '../lib/copy'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatMoneyExact, formatPercent } from '../lib/format'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'

interface ReportPageProps {
  plan: Plan
  result: ResultSummary | null
}

export function ReportPage({ plan, result }: ReportPageProps) {
  const [rows, setRows] = useState<Array<{ name: string; result: ResultSummary }>>([])
  const goal = retirementGoal(plan)

  useEffect(() => {
    let cancelled = false
    Promise.all(
      ['scenario-base', ...COMPARISON_SCENARIO_IDS].map(async (id) => {
        const scenario = findScenario(plan, id)
        const summary = await simulatePlanAsync(
          plan,
          { includeDrivers: false },
          scenario,
        )
        return { name: scenario.name, result: summary }
      }),
    ).then((next) => {
      if (!cancelled) setRows(next)
    })
    return () => {
      cancelled = true
    }
  }, [plan])

  if (!result) return <div className="page">Preparing the report…</div>

  const retirementYears = result.cash_flow.filter((row) => row.age >= result.retirement_age)
  const firstRetirement = retirementYears[0]
  const laterRetirement = retirementYears[Math.min(10, retirementYears.length - 1)]

  return (
    <div className="report">
      <div className="report__toolbar no-print">
        <button type="button" className="solid-button" onClick={() => window.print()}>
          Print or save PDF
        </button>
      </div>
      <article className="report__page">
        <header className="report__header">
          <div>
            <p className="eyebrow">Goals-First Planning</p>
            <h1>{householdLabel(plan)}</h1>
            <p>{formatMeetingDate(plan.household.meeting_date)}</p>
          </div>
          <p className="report__basis">Today&apos;s dollars · Before tax</p>
        </header>

        <p className="eyebrow">Goal</p>
        <h2>{goal?.name ?? 'Retirement lifestyle'}</h2>
        <p className="headline">{result.primary_outcome}</p>
        <p>
          Supported spending{' '}
          {supportedSpendingLabel(
            result.supported_annual_spending,
            result.supported_spending_above_bound,
            result.supported_spending_bound,
          )}{' '}
          a year, compared with the {formatMoney(result.goal_annual_spending)} goal.
        </p>

        <FanChart
          bands={result.confidence_band}
          trajectory={result.trajectory}
          retirementAge={result.retirement_age}
          compact
        />

        <div className="report__split">
          <section>
            <h3>Cash flow snapshot</h3>
            <table className="data-table data-table--dense">
              <thead>
                <tr>
                  <th>Age</th>
                  <th>Income</th>
                  <th>Spending</th>
                  <th>Withdrawal</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {[firstRetirement, laterRetirement].filter(Boolean).map((row) => (
                  <tr key={row!.age}>
                    <td>{row!.age}</td>
                    <td>{formatMoneyExact(row!.total_income)}</td>
                    <td>{formatMoneyExact(row!.living_spending + row!.goal_outflows)}</td>
                    <td>{formatMoneyExact(row!.portfolio_withdrawal)}</td>
                    <td>{formatMoneyExact(row!.ending_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h3>Assumptions</h3>
            <ul className="report__assumptions">
              <li>Real return {formatPercent(plan.assumptions.real_return)}</li>
              <li>Volatility {formatPercent(plan.assumptions.volatility)}</li>
              <li>Inflation {formatPercent(plan.assumptions.inflation)}</li>
              <li>Plan through age {result.planning_horizon_age}</li>
            </ul>
          </section>
        </div>

        <section>
          <h3>Scenarios</h3>
          <table className="data-table data-table--dense">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Funded</th>
                <th>Supported spending</th>
              </tr>
            </thead>
                <tbody>
              {(rows.length > 0 ? rows : [{ name: 'Base plan', result }]).map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{Math.round(row.result.success_rate * 100)}%</td>
                  <td>{formatMoney(row.result.supported_annual_spending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <p className="disclaimer">{ILLUSTRATIVE_ASSUMPTIONS_NOTE}</p>
      </article>
    </div>
  )
}
