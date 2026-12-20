import { useMemo, useState } from 'react'
import {
  REAL_RETURN_EXPLANATION,
  householdLabel,
  retirementGoal,
  retirementSpending,
} from '../data/defaults'
import { BEHAVIORAL_SCENARIO_IDS, COMPARISON_SCENARIO_IDS } from '../data/scenarios'
import { findScenario } from '../engine/scenarios'
import { supportedSpendingLabel } from '../lib/copy'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/format'
import { setAssumption, setRetirementSpending } from '../state/planUpdates'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'
import { NumberField } from './NumberField'
import { useSimulation } from '../hooks/useSimulation'

interface PresentModeProps {
  plan: Plan
  baseResult: ResultSummary | null
  onPlanChange: (plan: Plan) => void
  onExit: () => void
}

const STEPS = [
  'scenario-base',
  ...COMPARISON_SCENARIO_IDS,
  ...BEHAVIORAL_SCENARIO_IDS,
] as const

const PRESENT_OPTIONS = { includeDrivers: false } as const

export function PresentMode({ plan, baseResult, onPlanChange, onExit }: PresentModeProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const scenario = findScenario(plan, STEPS[stepIndex] ?? 'scenario-base')
  const { result } = useSimulation(
    plan,
    scenario.type === 'base' ? undefined : scenario,
    PRESENT_OPTIONS,
  )
  const goal = retirementGoal(plan)
  const shown = result ?? baseResult
  const comparison = useMemo(() => {
    if (!shown || !baseResult || scenario.type === 'base') return null
    return {
      funded: shown.success_rate - baseResult.success_rate,
      spending: shown.supported_annual_spending - baseResult.supported_annual_spending,
    }
  }, [shown, baseResult, scenario.type])

  if (!shown) {
    return <div className="present present--loading">Preparing the conversation…</div>
  }

  return (
    <div className="present">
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
              onClick={() => setStepIndex((index) => Math.min(STEPS.length - 1, index + 1))}
            >
              Next
            </button>
            <button type="button" className="solid-button" onClick={onExit}>
              Back to plan
            </button>
          </div>
        </header>

        <div className="present__grid">
          <div>
            <p className="eyebrow">{scenario.name} · Before tax</p>
            <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
            <h2 className="headline">{shown.primary_outcome}</h2>
            <p className="metric">
              {supportedSpendingLabel(
                shown.supported_annual_spending,
                shown.supported_spending_above_bound,
                shown.supported_spending_bound,
              )}
              <span> / year supported</span>
            </p>
            <p className="support-copy">
              Goal {formatMoney(shown.goal_annual_spending)} a year.
              {comparison
                ? ` Versus base: funded share ${comparison.funded >= 0 ? '+' : ''}${Math.round(comparison.funded * 100)} pts, supported spending ${comparison.spending >= 0 ? '+' : ''}${formatMoney(comparison.spending)}.`
                : ''}
            </p>
            <FanChart
              bands={shown.confidence_band}
              trajectory={shown.trajectory}
              retirementAge={shown.retirement_age}
              overlay={
                scenario.type === 'behavioral' && baseResult
                  ? { label: 'Base median', bands: baseResult.confidence_band }
                  : null
              }
              compact
            />
          </div>
          <aside className="present__side">
            <div>
              <p className="eyebrow">Illustrative real return</p>
              <strong>{formatPercent(plan.assumptions.real_return)}</strong>
            </div>
            <div>
              <p className="eyebrow">Inflation</p>
              <strong>{formatPercent(plan.assumptions.inflation)}</strong>
            </div>
            <div>
              <p className="eyebrow">Plan through</p>
              <strong>Age {shown.planning_horizon_age}</strong>
            </div>
            <p className="assumption-note">{REAL_RETURN_EXPLANATION}</p>
            <NumberField
              compact
              id="present-spending"
              label="Base plan spending"
              value={retirementSpending(plan)}
              min={0}
              step={1000}
              sliderMax={300000}
              prefix="$"
              onChange={(value) => onPlanChange(setRetirementSpending(plan, value))}
            />
            <NumberField
              compact
              id="present-return"
              label="Real return"
              value={plan.assumptions.real_return}
              min={0}
              max={0.1}
              step={0.001}
              percent
              suffix="%"
              onChange={(value) => onPlanChange(setAssumption(plan, 'real_return', value))}
            />
            <p className="rail-note">
              Step {stepIndex + 1} of {STEPS.length}. Figures are today&apos;s dollars, before tax.
            </p>
          </aside>
        </div>
      </div>
    </div>
  )
}
