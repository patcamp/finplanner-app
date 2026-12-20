import {
  REAL_RETURN_EXPLANATION,
  householdHorizonAge,
  retirementSpending,
} from '../data/defaults'
import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatMoneyExact, formatPercent } from '../lib/format'
import { setAssumption, setRetirementSpending } from '../state/planUpdates'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'
import { SliderField } from './SliderField'

interface MeetingModeProps {
  plan: Plan
  result: ResultSummary
  scenarioName: string
  onExit: () => void
  onPrint: () => void
  onPlanChange: (plan: Plan) => void
}

export function MeetingMode({
  plan,
  result,
  scenarioName,
  onExit,
  onPrint,
  onPlanChange,
}: MeetingModeProps) {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  const snapshot = result.assumption_snapshot
  const drivers = result.key_drivers.slice(0, 3)
  const horizonAge = result.planning_horizon_age ?? householdHorizonAge(plan)
  const spending = retirementSpending(plan)
  const partnerName = plan.household.partner_name?.trim()
  const householdLabel = partnerName
    ? `${plan.household.primary_client_name} and ${partnerName}`
    : plan.household.primary_client_name

  return (
    <div className="meeting">
      <header className="meeting__header">
        <div>
          <p className="meeting__mark">Planning conversation</p>
          <p className="meeting__client">{householdLabel}</p>
          <p className="meeting__date">{formatMeetingDate(plan.household.meeting_date)}</p>
        </div>
        <div className="meeting__actions no-print">
          <button type="button" className="text-button" onClick={onPrint}>
            Print summary
          </button>
          <button type="button" className="solid-button" onClick={onExit}>
            Back to plan
          </button>
        </div>
      </header>

      <p className="eyebrow">{scenarioName} · Before tax</p>
      <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
      <p className="meeting__funded">{result.primary_outcome}</p>
      <p className="meeting__range">
        {formatMoney(result.supported_annual_spending)}
        <span> / year</span>
      </p>
      <p className="meeting__outcome">
        Straight-line retirement spending this plan can support, before tax.
      </p>
      <p className="outcome-support">{result.success_range}</p>
      <p className="outcome-secondary-range">
        Ending portfolio, middle half: {formatMoney(result.ending_range_low)} to{' '}
        {formatMoney(result.ending_range_high)}
      </p>

      <div className="meeting__assumptions">
        <div>
          <p className="eyebrow">Real return</p>
          <strong>{formatPercent(snapshot.real_return)}</strong>
        </div>
        <div>
          <p className="eyebrow">Inflation</p>
          <strong>{formatPercent(snapshot.inflation)}</strong>
        </div>
        <div>
          <p className="eyebrow">Plan through</p>
          <strong>Age {horizonAge}</strong>
        </div>
      </div>
      <p className="assumption-note">{REAL_RETURN_EXPLANATION}</p>

      <div className="meeting__sliders no-print">
        <SliderField
          id="meeting-spending"
          label="Retirement spending"
          value={spending}
          min={20000}
          max={300000}
          step={1000}
          displayValue={formatMoneyExact(spending)}
          onChange={(value) => onPlanChange(setRetirementSpending(plan, value))}
        />
        <SliderField
          id="meeting-return"
          label="Expected real return"
          value={plan.assumptions.real_return}
          min={0}
          max={0.1}
          step={0.001}
          displayValue={formatPercent(plan.assumptions.real_return)}
          onChange={(value) => onPlanChange(setAssumption(plan, 'real_return', value))}
        />
      </div>

      <FanChart bands={result.confidence_band} trajectory={result.trajectory} />

      <section className="meeting__drivers">
        <h2>What matters most here</h2>
        <ul>
          {drivers.map((driver) => (
            <li key={driver.id}>
              <strong>
                {driver.label}: {driver.value}
              </strong>
              <span>{driver.explanation}</span>
            </li>
          ))}
        </ul>
      </section>

      {result.behavioral_delta ? (
        <p className="meeting__behavior">{result.behavioral_delta.summary}</p>
      ) : (
        <p className="meeting__behavior">
          The range comes from the assumptions above. It is a way to talk about
          uncertainty, not a promise of a single outcome. Figures are before tax.
        </p>
      )}
    </div>
  )
}
