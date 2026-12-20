import { formatMeetingDate } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/format'
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'

interface MeetingModeProps {
  plan: Plan
  result: ResultSummary
  scenarioName: string
  onExit: () => void
  onPrint: () => void
}

export function MeetingMode({
  plan,
  result,
  scenarioName,
  onExit,
  onPrint,
}: MeetingModeProps) {
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  const snapshot = result.assumption_snapshot
  const drivers = result.key_drivers.slice(0, 3)

  return (
    <div className="meeting">
      <header className="meeting__header">
        <div>
          <p className="meeting__mark">Planning conversation</p>
          <p className="meeting__client">{plan.household.primary_client_name}</p>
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

      <p className="eyebrow">{scenarioName}</p>
      <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
      <p className="meeting__range">
        {formatMoney(result.ending_range_low)} to {formatMoney(result.ending_range_high)}
      </p>
      <p className="meeting__outcome">{result.primary_outcome}</p>
      <p className="outcome-support">{result.success_range}</p>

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
          <strong>Age {snapshot.longevity_default}</strong>
        </div>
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
          uncertainty, not a promise of a single outcome.
        </p>
      )}
    </div>
  )
}
