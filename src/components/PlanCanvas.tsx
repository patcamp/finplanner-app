import {
  FIRM_DEFAULT_ASSUMPTIONS,
  REAL_RETURN_EXPLANATION,
  householdHorizonAge,
  portfolioValue,
  primaryMember,
  retirementSpending,
} from '../data/defaults'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatMoneyExact, formatPercent } from '../lib/format'
import {
  resetAssumptions,
  setAnnualSavings,
  setAssumption,
  setCurrentAge,
  setPortfolio,
  setRetirementAge,
  setRetirementSpending,
} from '../state/planUpdates'
import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { BehavioralCompare } from './BehavioralCompare'
import { FanChart } from './FanChart'
import { GoalsAndBuckets } from './GoalsAndBuckets'
import { HouseholdPanel } from './HouseholdPanel'
import { IncomePanel } from './IncomePanel'
import { ScenarioBar } from './ScenarioBar'
import { SliderField } from './SliderField'

interface PlanCanvasProps {
  plan: Plan
  result: ResultSummary
  scenarios: Scenario[]
  activeScenarioId: string
  onPlanChange: (plan: Plan) => void
  onScenarioChange: (scenarioId: string) => void
  onMeetingMode: () => void
  onPrint: () => void
  onResetPlan: () => void
}

export function PlanCanvas({
  plan,
  result,
  scenarios,
  activeScenarioId,
  onPlanChange,
  onScenarioChange,
  onMeetingMode,
  onPrint,
  onResetPlan,
}: PlanCanvasProps) {
  const member = primaryMember(plan)
  const currentAge = member.current_age
  const retirementAge = member.retirement_age ?? 65
  const portfolio = portfolioValue(plan)
  const spending = retirementSpending(plan)
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  const snapshot = result.assumption_snapshot
  const horizonAge = result.planning_horizon_age ?? householdHorizonAge(plan)
  const activeScenario =
    scenarios.find((scenario) => scenario.id === activeScenarioId) ?? scenarios[0]
  const partnerName = plan.household.partner_name?.trim()
  const householdLabel = partnerName
    ? `${plan.household.primary_client_name} and ${partnerName}`
    : plan.household.primary_client_name

  return (
    <div className="canvas">
      <header className="canvas__header">
        <div>
          <p className="eyebrow">Goals-first planning</p>
          <h1>Plan Canvas</h1>
          <p className="lede">
            {householdLabel}: {goal?.name ?? 'Retirement lifestyle'}.
            The figures below ask whether the goals stay funded, then show a
            before-tax range in today&apos;s dollars based on the assumptions beside
            them.
          </p>
          <p className="print-only print-meta">
            {householdLabel} · {goal?.name ?? 'Retirement lifestyle'} ·{' '}
            {formatMeetingDate(plan.household.meeting_date)}
          </p>
        </div>
        <div className="header-actions no-print">
          <button type="button" className="text-button" onClick={onResetPlan}>
            Reset to sample plan
          </button>
          <button type="button" className="text-button" onClick={onPrint}>
            Print summary
          </button>
          <button type="button" className="solid-button" onClick={onMeetingMode}>
            Meeting Mode
          </button>
        </div>
      </header>

      <ScenarioBar
        scenarios={scenarios}
        activeScenarioId={activeScenarioId}
        onSelect={onScenarioChange}
      />

      {result.behavioral_delta ? (
        <BehavioralCompare delta={result.behavioral_delta} />
      ) : null}

      <HouseholdPanel plan={plan} onPlanChange={onPlanChange} />

      <div className="canvas__grid">
        <section className="panel no-print" aria-labelledby="inputs-heading">
          <h2 id="inputs-heading">Current plan</h2>
          <SliderField
            id="age"
            label="Current age"
            value={currentAge}
            min={30}
            max={80}
            step={1}
            displayValue={String(currentAge)}
            onChange={(value) => onPlanChange(setCurrentAge(plan, value))}
          />
          <SliderField
            id="retirement-age"
            label="Retirement age"
            value={retirementAge}
            min={currentAge}
            max={Math.max(75, currentAge)}
            step={1}
            displayValue={String(retirementAge)}
            hint="Savings continue until this age. Retirement withdrawals begin then."
            onChange={(value) => onPlanChange(setRetirementAge(plan, value))}
          />
          <SliderField
            id="portfolio"
            label="Portfolio"
            value={Math.round(portfolio)}
            min={0}
            max={5000000}
            step={10000}
            displayValue={formatMoneyExact(portfolio)}
            onChange={(value) => onPlanChange(setPortfolio(plan, value))}
          />
          <SliderField
            id="savings"
            label="Annual savings"
            value={plan.annual_savings}
            min={0}
            max={150000}
            step={1000}
            displayValue={formatMoneyExact(plan.annual_savings)}
            hint="Held at the entered yearly amount. It does not automatically rise with inflation."
            onChange={(value) => onPlanChange(setAnnualSavings(plan, value))}
          />
          <SliderField
            id="spending"
            label="Retirement spending"
            value={spending}
            min={20000}
            max={300000}
            step={1000}
            displayValue={formatMoneyExact(spending)}
            hint="Today's dollars. Withdrawals keep this purchasing power."
            onChange={(value) => onPlanChange(setRetirementSpending(plan, value))}
          />
        </section>

        <section className="panel panel--outcome" aria-labelledby="outcome-heading">
          <p className="eyebrow">{activeScenario?.name ?? 'Base plan'} · Before tax</p>
          <h2 id="outcome-heading">Goals through the horizon</h2>
          <p className="outcome-funded">{result.primary_outcome}</p>
          <p className="outcome-range">
            {formatMoney(result.supported_annual_spending)}
            <span> / year</span>
          </p>
          <p className="outcome-caption">
            Retirement spending the straight-line path can support, today&apos;s
            dollars, before tax
          </p>
          <p className="outcome-support">{result.success_range}</p>
          <p className="outcome-secondary-range">
            Ending portfolio, middle half of {result.trials} paths:{' '}
            {formatMoney(result.ending_range_low)} to {formatMoney(result.ending_range_high)}
          </p>
          <div className="outcome-assumptions">
            <p>
              Real return {formatPercent(snapshot.real_return)} · Inflation{' '}
              {formatPercent(snapshot.inflation)} · Plan through age {horizonAge}
            </p>
            <p>{REAL_RETURN_EXPLANATION}</p>
          </div>
          <FanChart bands={result.confidence_band} trajectory={result.trajectory} />
          <dl className="outcome-stats">
            <div>
              <dt>Median ending value</dt>
              <dd>{formatMoney(result.median_ending_value)}</dd>
            </div>
            <div>
              <dt>Straight-line ending value</dt>
              <dd>{formatMoney(result.deterministic_ending_value)}</dd>
            </div>
          </dl>
        </section>

        <section className="panel no-print" aria-labelledby="assumptions-heading">
          <div className="panel__heading-row">
            <h2 id="assumptions-heading">Assumptions</h2>
            <button
              type="button"
              className="text-button"
              onClick={() => onPlanChange(resetAssumptions(plan))}
            >
              Reset to firm defaults
            </button>
          </div>
          <SliderField
            id="real-return"
            label="Expected real return"
            value={plan.assumptions.real_return}
            min={0}
            max={0.1}
            step={0.001}
            displayValue={formatPercent(plan.assumptions.real_return)}
            hint={REAL_RETURN_EXPLANATION}
            onChange={(value) =>
              onPlanChange(setAssumption(plan, 'real_return', value))
            }
          />
          <SliderField
            id="volatility"
            label="Volatility"
            value={plan.assumptions.volatility}
            min={0.04}
            max={0.25}
            step={0.005}
            displayValue={formatPercent(plan.assumptions.volatility)}
            onChange={(value) =>
              onPlanChange(setAssumption(plan, 'volatility', value))
            }
          />
          <SliderField
            id="inflation"
            label="Inflation"
            value={plan.assumptions.inflation}
            min={0}
            max={0.06}
            step={0.001}
            displayValue={formatPercent(plan.assumptions.inflation)}
            onChange={(value) =>
              onPlanChange(setAssumption(plan, 'inflation', value))
            }
          />
          <SliderField
            id="longevity"
            label="Longevity"
            value={plan.assumptions.longevity_default}
            min={Math.max(80, currentAge + 1)}
            max={105}
            step={1}
            displayValue={`Age ${plan.assumptions.longevity_default}`}
            hint={`Household plan-through age on the primary clock: ${horizonAge}.`}
            onChange={(value) =>
              onPlanChange(setAssumption(plan, 'longevity_default', value))
            }
          />
          <p className="assumption-note">
            Firm standard: {formatPercent(FIRM_DEFAULT_ASSUMPTIONS.real_return)} real
            return, {formatPercent(FIRM_DEFAULT_ASSUMPTIONS.volatility)} volatility,{' '}
            {formatPercent(FIRM_DEFAULT_ASSUMPTIONS.inflation)} inflation, age{' '}
            {FIRM_DEFAULT_ASSUMPTIONS.longevity_default}.
          </p>
        </section>
      </div>

      <IncomePanel plan={plan} onPlanChange={onPlanChange} />

      <GoalsAndBuckets plan={plan} onPlanChange={onPlanChange} />

      <section className="panel panel--drivers" aria-labelledby="drivers-heading">
        <h2 id="drivers-heading">What is driving this range</h2>
        <p className="lede">
          These are the assumptions that move the median ending value the most
          when they change a little.
        </p>
        <ol className="driver-list">
          {result.key_drivers.map((driver) => (
            <li key={driver.id}>
              <div className="driver-list__top">
                <strong>{driver.label}</strong>
                <span>{driver.value}</span>
                <em className={`impact impact--${driver.impact}`}>{driver.impact}</em>
              </div>
              <p>{driver.explanation}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel panel--snapshot" aria-labelledby="snapshot-heading">
        <h2 id="snapshot-heading">Assumptions used for this result</h2>
        <dl className="snapshot-grid">
          <div>
            <dt>Real return</dt>
            <dd>{formatPercent(snapshot.real_return)}</dd>
          </div>
          <div>
            <dt>Volatility</dt>
            <dd>{formatPercent(snapshot.volatility)}</dd>
          </div>
          <div>
            <dt>Inflation</dt>
            <dd>{formatPercent(snapshot.inflation)}</dd>
          </div>
          <div>
            <dt>Plan through</dt>
            <dd>Age {horizonAge}</dd>
          </div>
          <div>
            <dt>Paths</dt>
            <dd>{result.trials}</dd>
          </div>
          <div>
            <dt>Firm defaults</dt>
            <dd>{snapshot.firm_default_flag ? 'Yes' : 'Plan override'}</dd>
          </div>
        </dl>
        {snapshot.sequence_stress_enabled ? (
          <p className="assumption-note">
            Sequence stress is on at the start of retirement: a{' '}
            {formatPercent(snapshot.sequence_stress_drawdown ?? 0)} decline, then{' '}
            {snapshot.sequence_stress_years ?? 0} year in cash.
          </p>
        ) : null}
        <p className="assumption-note">
          Results are before tax. {REAL_RETURN_EXPLANATION}
        </p>
        <p className="assumption-note">{snapshot.notes}</p>
      </section>
    </div>
  )
}
