import {
  portfolioValue,
  primaryMember,
  retirementSpending,
} from '../data/defaults'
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
import type { Plan } from '../types/plan'
import type { ResultSummary } from '../types/result'
import { FanChart } from './FanChart'
import { SliderField } from './SliderField'

interface PlanCanvasProps {
  plan: Plan
  result: ResultSummary
  onPlanChange: (plan: Plan) => void
}

export function PlanCanvas({ plan, result, onPlanChange }: PlanCanvasProps) {
  const member = primaryMember(plan)
  const currentAge = member.current_age
  const retirementAge = member.retirement_age ?? 65
  const portfolio = portfolioValue(plan)
  const spending = retirementSpending(plan)
  const goal = plan.goals.find((item) => item.type === 'retirement_spending')
  const snapshot = result.assumption_snapshot

  return (
    <div className="canvas">
      <header className="canvas__header">
        <div>
          <p className="eyebrow">Goals-first planning</p>
          <h1>Plan Canvas</h1>
          <p className="lede">
            {plan.household.primary_client_name}: {goal?.name ?? 'Retirement goal'}.
            Adjust the plan and the range updates immediately.
          </p>
        </div>
        <p className="canvas__phase">Base plan</p>
      </header>

      <div className="canvas__grid">
        <section className="panel" aria-labelledby="inputs-heading">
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
            hint="Savings continue until this age. Spending withdrawals begin after it."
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
            hint="Entered as a fixed yearly amount. It does not automatically rise with inflation."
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
          <h2 id="outcome-heading">Outcome range</h2>
          <p className="outcome-range">
            {formatMoney(result.ending_range_low)}
            <span> to </span>
            {formatMoney(result.ending_range_high)}
          </p>
          <p className="outcome-caption">
            Ending portfolio, middle half of {result.trials} trials, today's dollars
          </p>
          <p className="outcome-primary">{result.primary_outcome}</p>
          <p className="outcome-support">{result.success_range}</p>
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

        <section className="panel" aria-labelledby="assumptions-heading">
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
            onChange={(value) =>
              onPlanChange(setAssumption(plan, 'longevity_default', value))
            }
          />
          <p className="assumption-note">{plan.assumptions.notes}</p>
        </section>
      </div>

      <section className="panel panel--drivers" aria-labelledby="drivers-heading">
        <h2 id="drivers-heading">Key drivers</h2>
        <p className="lede">
          Ranked by how much a modest change moves the median ending value.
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
            <dt>Longevity</dt>
            <dd>Age {snapshot.longevity_default}</dd>
          </div>
          <div>
            <dt>Trials</dt>
            <dd>{result.trials}</dd>
          </div>
          <div>
            <dt>Firm defaults</dt>
            <dd>{snapshot.firm_default_flag ? 'Yes' : 'Plan override'}</dd>
          </div>
        </dl>
        <p className="assumption-note">{snapshot.notes}</p>
      </section>
    </div>
  )
}
