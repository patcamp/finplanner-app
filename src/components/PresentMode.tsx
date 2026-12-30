import { useState } from 'react'
import {
  REAL_RETURN_EXPLANATION,
  householdLabel,
  retirementGoal,
} from '../data/defaults'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/format'
import { supportedSpendingLabel } from '../lib/copy'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { AssistantPanel } from './AssistantPanel'
import { FanChart } from './FanChart'

interface PresentModeProps {
  plan: Plan
  baseResult: ResultSummary | null
  spendingReady: boolean
  onPlanChange: (plan: Plan) => void
  onExit: () => void
}

const SLIDES = [
  'Goals and funded status',
  'Net worth',
  'Tax and cash flow',
  'Withdrawal and Roth comparison',
  'Where the money goes',
  'Stress tests',
] as const

export function PresentMode({ plan, baseResult, spendingReady, onPlanChange, onExit }: PresentModeProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [touchX, setTouchX] = useState<number | null>(null)
  const shown = baseResult
  const goal = retirementGoal(plan)

  if (!shown) {
    return <div className="present present--loading">Preparing the conversation…</div>
  }

  const estateTotal = Math.max(1, shown.estate.heirsNet + shown.estate.charity + shown.estate.totalTax)
  const retirementRows = shown.cash_flow.filter((row) => row.age >= shown.retirement_age).slice(0, 6)

  return (
    <div
      className="present"
      onTouchStart={(event) => setTouchX(event.changedTouches[0]?.clientX ?? null)}
      onTouchEnd={(event) => {
        if (touchX == null) return
        const delta = (event.changedTouches[0]?.clientX ?? touchX) - touchX
        if (delta < -40) setStepIndex((index) => Math.min(SLIDES.length - 1, index + 1))
        if (delta > 40) setStepIndex((index) => Math.max(0, index - 1))
        setTouchX(null)
      }}
    >
      <div className="present__stage">
        <header className="present__header">
          <div>
            <p className="eyebrow">Planning conversation</p>
            <p className="present__client">{householdLabel(plan)}</p>
            <p className="muted">{formatMeetingDate(plan.household.meeting_date)}</p>
          </div>
          <div className="present__actions no-print">
            <button
              type="button"
              className="ghost-button"
              onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => setStepIndex((index) => Math.min(SLIDES.length - 1, index + 1))}
            >
              Next
            </button>
            <button type="button" className="ghost-button" onClick={() => setAssistantOpen(true)}>
              Advisor assistant
            </button>
            <button type="button" className="solid-button" onClick={onExit}>
              Back to plan
            </button>
          </div>
        </header>

        <div className="present__grid">
          <div>
            <p className="eyebrow">
              {SLIDES[stepIndex]} · {plan.tax.display_basis === 'before_tax' ? 'Before tax' : 'After tax'}
            </p>

            {stepIndex === 0 ? (
              <>
                <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
                <h2 className="headline">{shown.primary_outcome}</h2>
                <p className="metric" data-testid="present-supported-spending">
                  {spendingReady ? (
                    <>
                      {supportedSpendingLabel(
                        shown.supported_annual_spending,
                        shown.supported_spending_above_bound,
                        shown.supported_spending_bound,
                      )}
                      <span> / year supported</span>
                    </>
                  ) : (
                    <span className="metric-skeleton">Calculating supported spending…</span>
                  )}
                </p>
                <FanChart
                  bands={shown.confidence_band}
                  trajectory={shown.trajectory}
                  retirementAge={shown.retirement_age}
                  compact
                />
              </>
            ) : null}

            {stepIndex === 1 ? (
              <>
                <h1>What the household owns</h1>
                <div className="metric-grid">
                  <div>
                    <p className="eyebrow">Net worth</p>
                    <p className="metric">{formatMoney(shown.net_worth.netWorth)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Liquid</p>
                    <p className="metric metric--secondary">{formatMoney(shown.net_worth.liquid)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Illiquid</p>
                    <p className="metric metric--secondary">{formatMoney(shown.net_worth.illiquid)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Outside the estate</p>
                    <p className="metric metric--secondary">
                      {formatMoney(shown.net_worth.outsideEstate)}
                    </p>
                  </div>
                </div>
                <p className="support-copy">
                  Liquid assets can fund spending. Real estate, a business, and private funds
                  stay on the balance sheet and in the estate picture.
                </p>
              </>
            ) : null}

            {stepIndex === 2 ? (
              <>
                <h1>Cash flow and taxes</h1>
                <p className="support-copy">
                  Age {shown.retirement_age}: AGI {formatMoney(shown.cash_flow.find((row) => row.age === shown.retirement_age)?.agi ?? 0)},
                  bracket room {formatMoney(shown.cash_flow.find((row) => row.age === shown.retirement_age)?.bracket_headroom ?? 0)}.
                </p>
                <table className="data-table data-table--dense">
                  <thead>
                    <tr>
                      <th>Age</th>
                      <th>Income</th>
                      <th>Spending</th>
                      <th>Tax</th>
                      <th>Withdrawal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {retirementRows.map((row) => (
                      <tr key={row.age}>
                        <td>{row.age}</td>
                        <td>{formatMoney(row.total_income)}</td>
                        <td>{formatMoney(row.living_spending)}</td>
                        <td>{formatMoney(row.total_tax)}</td>
                        <td>{formatMoney(row.portfolio_withdrawal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="support-copy">
                  Lifetime taxes on the straight-line path are about {formatMoney(shown.lifetime_taxes)}.
                </p>
              </>
            ) : null}

            {stepIndex === 3 ? (
              <>
                <h1>How withdrawals and conversions change the result</h1>
                <p className="support-copy">Funded shares use the same 1,000 seeded paths as the plan headline.</p>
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
                    {[...shown.withdrawal_comparison, ...shown.roth_comparison].map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td>{formatMoney(row.lifetime_taxes)}</td>
                        <td>{Math.round(row.funded_share * 100)}%</td>
                        <td>{formatMoney(row.after_tax_estate_to_heirs)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {stepIndex === 4 ? (
              <>
                <h1>Where the money goes</h1>
                <div className="estate-bars">
                  <div>
                    <span>Heirs</span>
                    <i style={{ width: `${(shown.estate.heirsNet / estateTotal) * 100}%` }} />
                    <strong>{formatMoney(shown.estate.heirsNet)}</strong>
                  </div>
                  <div>
                    <span>Charity</span>
                    <i
                      className="estate-bars__charity"
                      style={{ width: `${(shown.estate.charity / estateTotal) * 100}%` }}
                    />
                    <strong>{formatMoney(shown.estate.charity)}</strong>
                  </div>
                  <div>
                    <span>Taxes</span>
                    <i
                      className="estate-bars__tax"
                      style={{ width: `${(shown.estate.totalTax / estateTotal) * 100}%` }}
                    />
                    <strong>{formatMoney(shown.estate.totalTax)}</strong>
                  </div>
                </div>
                <p className="support-copy">
                  Federal estate tax {formatMoney(shown.estate.federalTax)}. State estate tax{' '}
                  {formatMoney(shown.estate.stateTax)}
                  {shown.estate.nyCliffApplied ? ', including the New York cliff' : ''}.
                </p>
              </>
            ) : null}

            {stepIndex === 5 ? (
              <>
                <h1>What could still go wrong</h1>
                <p className="support-copy">
                  The Stress tab on the plan compares a cash move after a drop, a retirement
                  downturn, a 2008-style crash, 1970s-style inflation, long-term care, an early
                  death, and a 50% fall in a concentrated stock position.
                </p>
                <FanChart
                  bands={shown.confidence_band}
                  trajectory={shown.trajectory}
                  retirementAge={shown.retirement_age}
                  compact
                />
              </>
            ) : null}
          </div>
          <aside className="present__side">
            <div>
              <p className="eyebrow">Illustrative real return</p>
              <strong>{formatPercent(plan.assumptions.real_return)}</strong>
            </div>
            <div>
              <p className="eyebrow">Net worth</p>
              <strong>{formatMoney(shown.net_worth.netWorth)}</strong>
            </div>
            <div>
              <p className="eyebrow">Plan through</p>
              <strong>Age {shown.planning_horizon_age}</strong>
            </div>
            <p className="assumption-note">{REAL_RETURN_EXPLANATION}</p>
            <p className="rail-note">
              Slide {stepIndex + 1} of {SLIDES.length}. Illustrative, not tax or legal advice.
            </p>
          </aside>
        </div>
      </div>
      {assistantOpen ? (
        <AssistantPanel
          clientId={plan.household.id}
          plan={plan}
          discreet
          onPlanChange={onPlanChange}
          onClose={() => setAssistantOpen(false)}
        />
      ) : null}
    </div>
  )
}
