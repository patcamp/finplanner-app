import { useEffect, useState } from 'react'
import {
  ILLUSTRATIVE_ASSUMPTIONS_NOTE,
  householdLabel,
  retirementGoal,
} from '../data/defaults'
import { COMPARISON_SCENARIO_IDS, STRESS_SCENARIO_IDS } from '../data/scenarios'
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
  const [strategyRows, setStrategyRows] = useState<ResultSummary['withdrawal_comparison']>([])
  const [planningRows, setPlanningRows] = useState<ResultSummary['planning_comparison']>([])
  const goal = retirementGoal(plan)

  useEffect(() => {
    let cancelled = false
    Promise.all(
      ['scenario-base', ...COMPARISON_SCENARIO_IDS, ...STRESS_SCENARIO_IDS].map(async (id) => {
        const scenario = findScenario(plan, id)
        const summary = await simulatePlanAsync(
          plan,
          { includeDrivers: false, includeComparisons: false },
          scenario,
        )
        return { name: scenario.name, result: summary }
      }),
    ).then((next) => {
      if (!cancelled) setRows(next)
    })
    simulatePlanAsync(plan, { includeDrivers: false, includeComparisons: true }).then((summary) => {
      if (!cancelled) {
        setStrategyRows([...summary.withdrawal_comparison, ...summary.roth_comparison])
        setPlanningRows(summary.planning_comparison ?? [])
      }
    })
    return () => {
      cancelled = true
    }
  }, [plan])

  if (!result) return <div className="page">Preparing the report…</div>

  const retirementYears = result.cash_flow.filter((row) => row.age >= result.retirement_age)
  const snapshot = [
    retirementYears[0],
    retirementYears[Math.min(8, retirementYears.length - 1)],
    retirementYears[Math.min(16, retirementYears.length - 1)],
  ].filter(Boolean)
  const estateTotal = Math.max(1, result.estate.heirsNet + result.estate.charity + result.estate.totalTax)

  return (
    <div className="report">
      <div className="report__toolbar no-print">
        <button type="button" className="solid-button report-print" onClick={() => window.print()}>
          Print or save PDF
        </button>
        <button
          type="button"
          className="solid-button report-share"
          onClick={() => {
            const text = `${householdLabel(plan)}. ${result?.primary_outcome ?? 'Planning report'}`
            if (navigator.share) void navigator.share({ title: 'Goals-First Planning', text })
            else void navigator.clipboard?.writeText(text)
          }}
        >
          Share summary
        </button>
        <p className="report-share-note">On a phone, view or share this report. Print it from a desktop.</p>
      </div>

      <article className="report__page report-summary" data-testid="one-page-summary">
        <header className="report__header">
          <div>
            <p className="eyebrow">One-page summary</p>
            <h1>{householdLabel(plan)}</h1>
            <p>{formatMeetingDate(plan.household.meeting_date)}</p>
          </div>
        </header>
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
        <div className="metric-grid">
          <div>
            <p className="eyebrow">Funded</p>
            <p>{Math.round(result.success_rate * 100)}%</p>
          </div>
          <div>
            <p className="eyebrow">Median lifetime taxes</p>
            <p>{formatMoney(result.median_lifetime_taxes)}</p>
          </div>
          <div>
            <p className="eyebrow">Median ending wealth</p>
            <p>{formatMoney(result.median_path_ending)}</p>
          </div>
          <div>
            <p className="eyebrow">Median to heirs</p>
            <p>{formatMoney(result.median_heirs)}</p>
          </div>
        </div>
        <p className="assumption-note">
          Taxes, ending wealth, and the amount to heirs are from the median of the 1,000 paths.
          Illustrative real return {formatPercent(plan.assumptions.real_return)}. Not tax or legal advice.
        </p>
      </article>

      <article className="report__page">
        <header className="report__header">
          <div>
            <p className="eyebrow">Goals-First Planning</p>
            <h1>{householdLabel(plan)}</h1>
            <p>{formatMeetingDate(plan.household.meeting_date)}</p>
          </div>
          <p className="report__basis">
            Today&apos;s dollars · {plan.tax.display_basis === 'before_tax' ? 'Before tax' : 'After tax'}
            <br />
            Seed {result.seed} · Engine {result.engine_version} · Tax tables {result.tax_table_version}
          </p>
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
        <h3>Balance sheet</h3>
        <div className="metric-grid">
          <div>
            <p className="eyebrow">Net worth</p>
            <p>{formatMoneyExact(result.net_worth.netWorth)}</p>
          </div>
          <div>
            <p className="eyebrow">Liquid</p>
            <p>{formatMoneyExact(result.net_worth.liquid)}</p>
          </div>
          <div>
            <p className="eyebrow">Illiquid</p>
            <p>{formatMoneyExact(result.net_worth.illiquid)}</p>
          </div>
          <div>
            <p className="eyebrow">Inside / outside the estate</p>
            <p>
              {formatMoney(result.net_worth.insideEstate)} / {formatMoney(result.net_worth.outsideEstate)}
            </p>
          </div>
        </div>
      </article>

      <article className="report__page">
        <h2>Cash flow, taxes, and strategies</h2>
        <table className="data-table data-table--dense">
          <thead>
            <tr>
              <th>Age</th>
              <th>Income</th>
              <th>Spending</th>
              <th>Tax</th>
              <th>Withdrawal</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.map((row) => (
              <tr key={row!.age}>
                <td>{row!.age}</td>
                <td>{formatMoneyExact(row!.total_income)}</td>
                <td>{formatMoneyExact(row!.living_spending + row!.goal_outflows)}</td>
                <td>{formatMoneyExact(row!.total_tax)}</td>
                <td>{formatMoneyExact(row!.portfolio_withdrawal)}</td>
                <td>{formatMoneyExact(row!.ending_balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Tax summary</h3>
        <p>
          Lifetime taxes on the median path are about {formatMoney(result.median_lifetime_taxes)}.
          The straight-line path is about {formatMoney(result.lifetime_taxes)}.
          The first retirement year shows AGI {formatMoney(result.cash_flow.find((row) => row.age === result.retirement_age)?.agi ?? 0)},
          with {formatMoney(result.cash_flow.find((row) => row.age === result.retirement_age)?.bracket_headroom ?? 0)} of room left in the current ordinary bracket.
        </p>
        <h3>Withdrawal and Roth comparison</h3>
        <p>
          The Current plan row is the same in each table. Other rows are differences from that row.
          Taxes, ending wealth, and heirs come from the median of the 1,000 paths.
        </p>
        <table className="data-table data-table--dense">
          <thead>
            <tr>
              <th>Approach</th>
              <th>Lifetime taxes</th>
              <th>Funded</th>
              <th>To heirs</th>
            </tr>
          </thead>
          <tbody>
            {[...(strategyRows.length > 0 ? strategyRows : [...result.withdrawal_comparison, ...result.roth_comparison])].map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{formatMoney(row.lifetime_taxes)}</td>
                <td>{Math.round(row.funded_share * 100)}%</td>
                <td>{formatMoney(row.after_tax_estate_to_heirs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Planning actions</h3>
        <p>
          Loss harvesting is measured on paths with down years. Asset location keeps the portfolio return unchanged.
          Net unrealized appreciation uses the stored employer-stock basis and market value.
        </p>
        <table className="data-table data-table--dense">
          <thead>
            <tr>
              <th>Action</th>
              <th>Lifetime taxes</th>
              <th>Funded</th>
            </tr>
          </thead>
          <tbody>
            {(planningRows.length > 0 ? planningRows : result.planning_comparison ?? []).map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{formatMoney(row.lifetime_taxes)}</td>
                <td>{Math.round(row.funded_share * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Estate summary</h3>
        <div className="estate-bars">
          <div>
            <span>Heirs</span>
            <i style={{ width: `${(result.estate.heirsNet / estateTotal) * 100}%` }} />
            <strong>{formatMoney(result.estate.heirsNet)}</strong>
          </div>
          <div>
            <span>Charity</span>
            <i
              className="estate-bars__charity"
              style={{ width: `${(result.estate.charity / estateTotal) * 100}%` }}
            />
            <strong>{formatMoney(result.estate.charity)}</strong>
          </div>
          <div>
            <span>Taxes</span>
            <i
              className="estate-bars__tax"
              style={{ width: `${(result.estate.totalTax / estateTotal) * 100}%` }}
            />
            <strong>{formatMoney(result.estate.totalTax)}</strong>
          </div>
        </div>
      </article>

      <article className="report__page">
        <h2>Scenarios, stress tests, and assumptions</h2>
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
        <h3>Assumptions</h3>
        <ul className="report__assumptions">
          <li>Illustrative real return {formatPercent(plan.assumptions.real_return)}</li>
          <li>Volatility {formatPercent(plan.assumptions.volatility)}</li>
          <li>Inflation {formatPercent(plan.assumptions.inflation)}</li>
          <li>Plan through age {result.planning_horizon_age}</li>
          <li>Federal tax uses 2026 brackets and the standard deduction</li>
          <li>
            State tax:{' '}
            {plan.tax.state_preset === 'ny_nyc'
              ? 'New York and New York City preset'
              : plan.tax.state_preset === 'custom'
                ? formatPercent(plan.tax.state_ordinary_rate)
                : 'none'}
          </li>
        </ul>
        <p className="disclaimer">
          {ILLUSTRATIVE_ASSUMPTIONS_NOTE} This report is illustrative and is not tax or legal
          advice. Estate figures are a planning sketch, not a substitute for counsel.
        </p>
      </article>
    </div>
  )
}
