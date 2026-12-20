import { partnerMember } from '../data/defaults'
import { formatMoneyExact } from '../lib/format'
import {
  addIncomeStream,
  removeIncomeStream,
  updateIncomeStream,
} from '../state/planUpdates'
import type { IncomeStream, IncomeType, Plan } from '../types/plan'
import { SliderField } from './SliderField'

interface IncomePanelProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
}

const TYPE_LABELS: Record<IncomeType, string> = {
  salary: 'Salary',
  social_security: 'Social Security',
  pension: 'Pension',
  other: 'Other income',
}

function streamLabel(stream: IncomeStream): string {
  return stream.notes?.trim() || TYPE_LABELS[stream.type]
}

export function IncomePanel({ plan, onPlanChange }: IncomePanelProps) {
  const partner = partnerMember(plan)

  return (
    <section className="panel panel--ownership no-print" aria-labelledby="income-heading">
      <h2 id="income-heading">Income</h2>
      <p className="lede">
        Social Security, a pension, or other income reduces how much the
        portfolio needs to supply. Amounts are before tax, in today&apos;s dollars
        when inflation-adjusted.
      </p>

      {plan.income_streams.length === 0 ? (
        <p className="assumption-note">No income streams yet. Add one to include it in the projection.</p>
      ) : (
        <ul className="goal-list">
          {plan.income_streams.map((stream) => (
            <li key={stream.id}>
              <div className="goal-list__top">
                <strong>{streamLabel(stream)}</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onPlanChange(removeIncomeStream(plan, stream.id))}
                >
                  Remove
                </button>
              </div>
              <SliderField
                id={`income-amount-${stream.id}`}
                label={`${streamLabel(stream)} amount`}
                value={stream.annual_amount}
                min={0}
                max={150000}
                step={1000}
                displayValue={formatMoneyExact(stream.annual_amount)}
                onChange={(value) =>
                  onPlanChange(updateIncomeStream(plan, stream.id, { annual_amount: value }))
                }
              />
              <SliderField
                id={`income-start-${stream.id}`}
                label="Start age"
                value={stream.start_age}
                min={40}
                max={80}
                step={1}
                displayValue={`Age ${stream.start_age}`}
                hint="Uses the owner's age. Income then offsets portfolio withdrawals."
                onChange={(value) =>
                  onPlanChange(updateIncomeStream(plan, stream.id, { start_age: value }))
                }
              />
              {partner ? (
                <label className="text-field">
                  <span>Owner</span>
                  <select
                    value={stream.owner === 'partner' ? 'partner' : 'primary'}
                    onChange={(event) =>
                      onPlanChange(
                        updateIncomeStream(plan, stream.id, {
                          owner: event.target.value,
                        }),
                      )
                    }
                  >
                    <option value="primary">Primary client</option>
                    <option value="partner">Partner</option>
                  </select>
                </label>
              ) : null}
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={stream.inflation_adjusted}
                  onChange={(event) =>
                    onPlanChange(
                      updateIncomeStream(plan, stream.id, {
                        inflation_adjusted: event.target.checked,
                      }),
                    )
                  }
                />
                <span>Inflation-adjusted</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="inline-actions">
        <button
          type="button"
          className="text-button"
          onClick={() => onPlanChange(addIncomeStream(plan, 'social_security'))}
        >
          Add Social Security
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => onPlanChange(addIncomeStream(plan, 'pension'))}
        >
          Add pension
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => onPlanChange(addIncomeStream(plan, 'other'))}
        >
          Add other income
        </button>
      </div>
    </section>
  )
}
