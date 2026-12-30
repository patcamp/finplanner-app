import { useEffect, useState } from 'react'
import {
  REAL_RETURN_EXPLANATION,
  householdLabel,
  primaryMember,
  retirementGoal,
  retirementSpending,
} from '../data/defaults'
import { fundedStatus } from '../engine/meetingRun'
import { simulatePlanAsync } from '../engine/simulateClient'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatPercent, formatSignedPoints } from '../lib/format'
import { supportedSpendingLabel } from '../lib/copy'
import { setRetirementAge, setRetirementSpending } from '../state/planUpdates'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { AssistantPanel } from './AssistantPanel'
import { Badge } from './ui'
import { FanChart } from './FanChart'

interface PresentModeProps {
  plan: Plan
  baseResult: ResultSummary | null
  spendingReady: boolean
  onPlanChange: (plan: Plan) => void
  onExit: () => void
}

const SLIDES = [
  'Household',
  'Overview',
  'Projections',
  'Live scenario',
  'Comparison',
  'Summary',
] as const

export function PresentMode({ plan, baseResult, spendingReady, onPlanChange, onExit }: PresentModeProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [touchX, setTouchX] = useState<number | null>(null)
  const [liveAge, setLiveAge] = useState(primaryMember(plan).retirement_age ?? 65)
  const [liveSpend, setLiveSpend] = useState(retirementSpending(plan))
  const [liveResult, setLiveResult] = useState<ResultSummary | null>(null)
  const [compareResult, setCompareResult] = useState<ResultSummary | null>(null)
  const shown = baseResult
  const goal = retirementGoal(plan)
  const member = primaryMember(plan)
  const fundedPercent = shown ? Math.round(shown.success_rate * 100) : 0
  const status = shown ? fundedStatus(shown.success_rate) : 'Watch'
  const statusTone = status === 'On track' ? 'good' : status === 'Watch' ? 'watch' : 'alert'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        setStepIndex((index) => Math.min(SLIDES.length - 1, index + 1))
      }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        setStepIndex((index) => Math.max(0, index - 1))
      }
      if (event.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit])

  useEffect(() => {
    if (stepIndex !== 3) return
    let cancelled = false
    const draft = setRetirementSpending(setRetirementAge(plan, liveAge), liveSpend)
    simulatePlanAsync(draft, {
      includeDrivers: false,
      includeComparisons: false,
      includeSupportedSpending: true,
    }).then((summary) => {
      if (!cancelled) setLiveResult(summary)
    })
    return () => {
      cancelled = true
    }
  }, [plan, stepIndex, liveAge, liveSpend])

  useEffect(() => {
    if (stepIndex !== 4 || !shown) return
    let cancelled = false
    const draft = setRetirementAge(plan, Math.max(member.current_age, (member.retirement_age ?? 65) - 2))
    simulatePlanAsync(draft, {
      includeDrivers: false,
      includeComparisons: false,
    }).then((summary) => {
      if (!cancelled) setCompareResult(summary)
    })
    return () => {
      cancelled = true
    }
  }, [plan, stepIndex, shown, member.current_age, member.retirement_age])

  if (!shown) {
    return <div className="present present--loading">Preparing the conversation…</div>
  }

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
            {stepIndex === 0 ? null : (
              <>
                <p className="present__client">{householdLabel(plan)}</p>
                <p className="muted">{formatMeetingDate(plan.household.meeting_date)}</p>
              </>
            )}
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

        <div className={`present__grid${stepIndex === 0 ? ' present__grid--title' : ''}`}>
          <div className="present__body">
            {stepIndex === 0 ? null : (
              <p className="eyebrow">
                {SLIDES[stepIndex]} · {plan.tax.display_basis === 'before_tax' ? 'Before tax' : 'After tax'}
              </p>
            )}

            {stepIndex === 0 ? (
              <div className="present-title">
                <p className="eyebrow">Planning conversation</p>
                <h1>{householdLabel(plan)}</h1>
                <p className="present-title__date">{formatMeetingDate(plan.household.meeting_date)}</p>
                <p className="present-title__goal">{goal?.name ?? 'Retirement lifestyle'}</p>
                <div className="present-kpis">
                  <div>
                    <p className="eyebrow">Net worth</p>
                    <p className="metric">{formatMoney(shown.net_worth.netWorth)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Funded status</p>
                    <p className="metric">
                      <Badge tone={statusTone}>
                        <span className="present-badge">{status} · {fundedPercent}%</span>
                      </Badge>
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow">Supported spending</p>
                    <p className="metric" data-testid="present-supported-spending">
                      {spendingReady ? (
                        <>
                          {supportedSpendingLabel(
                            shown.supported_annual_spending,
                            shown.supported_spending_above_bound,
                            shown.supported_spending_bound,
                          )}
                          <span> vs {formatMoney(shown.goal_annual_spending)} goal</span>
                        </>
                      ) : (
                        <span className="metric-skeleton">Calculating supported spending…</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow">Plan through</p>
                    <p className="metric">Age {shown.planning_horizon_age}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {stepIndex === 1 ? (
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
                <div className="readiness">
                  <div className="readiness__meter" aria-hidden="true">
                    <span style={{ width: `${Math.round(shown.success_rate * 100)}%` }} />
                  </div>
                  <p>{Math.round(shown.success_rate * 100)}% of paths stay funded.</p>
                </div>
                <FanChart
                  bands={shown.confidence_band}
                  trajectory={shown.trajectory}
                  retirementAge={shown.retirement_age}
                />
              </>
            ) : null}

            {stepIndex === 2 ? (
              <>
                <h1>How the portfolio may unfold</h1>
                <FanChart
                  bands={shown.confidence_band}
                  trajectory={shown.trajectory}
                  retirementAge={shown.retirement_age}
                />
                <p className="support-copy">
                  Median ending wealth {formatMoney(shown.median_path_ending)}. The middle half ends
                  between {formatMoney(shown.ending_range_low)} and {formatMoney(shown.ending_range_high)}.
                </p>
              </>
            ) : null}

            {stepIndex === 3 ? (
              <>
                <h1>Try a change while we talk</h1>
                <div className="present-live">
                  <label>
                    Retirement age
                    <input
                      type="number"
                      value={liveAge}
                      onChange={(event) => setLiveAge(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Retirement spending
                    <input
                      type="number"
                      value={liveSpend}
                      onChange={(event) => setLiveSpend(Number(event.target.value))}
                    />
                  </label>
                </div>
                {liveResult ? (
                  <>
                    <p className="headline">{liveResult.primary_outcome}</p>
                    <p>
                      Supported spending{' '}
                      {supportedSpendingLabel(
                        liveResult.supported_annual_spending,
                        liveResult.supported_spending_above_bound,
                        liveResult.supported_spending_bound,
                      )}
                      . {formatSignedPoints(liveResult.success_rate - shown.success_rate)} versus the
                      current plan.
                    </p>
                    <FanChart
                      bands={shown.confidence_band}
                      trajectory={shown.trajectory}
                      retirementAge={shown.retirement_age}
                      overlay={{ label: 'Live scenario', bands: liveResult.confidence_band }}
                    />
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => onPlanChange(setRetirementSpending(setRetirementAge(plan, liveAge), liveSpend))}
                    >
                      Keep this change
                    </button>
                  </>
                ) : (
                  <p>Updating the live scenario…</p>
                )}
              </>
            ) : null}

            {stepIndex === 4 ? (
              <>
                <h1>Base plan and retiring two years earlier</h1>
                <div className="compare-cards">
                  <article>
                    <p className="eyebrow">Current plan</p>
                    <p className="metric">{Math.round(shown.success_rate * 100)}%</p>
                    <p>{formatMoney(shown.supported_annual_spending)} supported</p>
                  </article>
                  <article>
                    <p className="eyebrow">Retire 2 years earlier</p>
                    <p className="metric">
                      {compareResult ? `${Math.round(compareResult.success_rate * 100)}%` : '…'}
                    </p>
                    <p>
                      {compareResult
                        ? `${formatMoney(compareResult.supported_annual_spending)} supported`
                        : 'Updating…'}
                    </p>
                  </article>
                </div>
                {compareResult ? (
                  <FanChart
                    bands={shown.confidence_band}
                    trajectory={shown.trajectory}
                    retirementAge={shown.retirement_age}
                    overlay={{ label: 'Retire 2 years earlier', bands: compareResult.confidence_band }}
                  />
                ) : null}
              </>
            ) : null}

            {stepIndex === 5 ? (
              <div className="present-title">
                <h1>Where this leaves the household</h1>
                <p className="headline">{shown.primary_outcome}</p>
                <div className="present-kpis">
                  <div>
                    <p className="eyebrow">Supported spending</p>
                    <p className="metric">
                      {supportedSpendingLabel(
                        shown.supported_annual_spending,
                        shown.supported_spending_above_bound,
                        shown.supported_spending_bound,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow">Spending goal</p>
                    <p className="metric">{formatMoney(shown.goal_annual_spending)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Median lifetime taxes</p>
                    <p className="metric">{formatMoney(shown.median_lifetime_taxes)}</p>
                  </div>
                  <div>
                    <p className="eyebrow">Median to heirs</p>
                    <p className="metric">{formatMoney(shown.median_heirs)}</p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <footer className="present__footer">
          <span>
            Slide {stepIndex + 1} of {SLIDES.length}. Illustrative real return{' '}
            {formatPercent(plan.assumptions.real_return)}. {REAL_RETURN_EXPLANATION}
          </span>
        </footer>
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
