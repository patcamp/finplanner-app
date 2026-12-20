import { partnerMember, primaryMember } from '../data/defaults'
import { formatMoneyExact } from '../lib/format'
import {
  addIncomeStream,
  addPartner,
  removeIncomeStream,
  removePartner,
  setBaselineSpending,
  setBucketValue,
  setClientName,
  setCurrentAge,
  setMeetingDate,
  setPartnerAge,
  setPartnerName,
  setPrimaryLongevity,
  setRetirementAge,
  setSurvivorSpending,
  updateIncomeStream,
} from '../state/planUpdates'
import type { AssetBucketType, IncomeType, Plan } from '../types/plan'
import { NumberField } from './NumberField'

interface HouseholdPageProps {
  plan: Plan
  onPlanChange: (plan: Plan) => void
}

const BUCKETS: Array<{ type: AssetBucketType; label: string }> = [
  { type: 'taxable', label: 'Taxable' },
  { type: 'tax_deferred', label: 'Tax-deferred' },
  { type: 'tax_free', label: 'Roth' },
]

const INCOME_TYPES: Array<{ type: IncomeType; label: string }> = [
  { type: 'salary', label: 'Salary' },
  { type: 'social_security', label: 'Social Security' },
  { type: 'pension', label: 'Pension' },
  { type: 'other', label: 'Other' },
]

export function HouseholdPage({ plan, onPlanChange }: HouseholdPageProps) {
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <p className="eyebrow">Setup</p>
          <h1>Household</h1>
          <p className="lede">
            People, accounts, income, and spending. Amounts can be typed. Social Security
            claiming age updates the benefit using illustrative claiming factors.
          </p>
        </div>
      </div>

      <section className="panel">
        <h2>Meeting</h2>
        <div className="form-grid">
          <label className="text-field">
            <span>Primary client</span>
            <input
              value={plan.household.primary_client_name}
              onChange={(event) => onPlanChange(setClientName(plan, event.target.value))}
            />
          </label>
          <label className="text-field">
            <span>Meeting date</span>
            <input
              type="date"
              value={plan.household.meeting_date ?? ''}
              onChange={(event) => onPlanChange(setMeetingDate(plan, event.target.value))}
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="panel__heading-row">
          <h2>People</h2>
          {partner ? (
            <button type="button" className="text-button" onClick={() => onPlanChange(removePartner(plan))}>
              Remove spouse or partner
            </button>
          ) : (
            <button type="button" className="text-button" onClick={() => onPlanChange(addPartner(plan))}>
              Add a spouse or partner
            </button>
          )}
        </div>
        <table className="data-table data-table--edit">
          <thead>
            <tr>
              <th>Role</th>
              <th>Name</th>
              <th>Current age</th>
              <th>Retirement age</th>
              <th>Plan through</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Primary</td>
              <td>
                <input
                  value={primary.name}
                  onChange={(event) => onPlanChange(setClientName(plan, event.target.value))}
                />
              </td>
              <td>
                <input
                  type="number"
                  value={primary.current_age}
                  onChange={(event) => onPlanChange(setCurrentAge(plan, Number(event.target.value)))}
                />
              </td>
              <td>
                <input
                  type="number"
                  value={primary.retirement_age ?? 65}
                  onChange={(event) =>
                    onPlanChange(setRetirementAge(plan, Number(event.target.value)))
                  }
                />
              </td>
              <td>
                <input
                  type="number"
                  value={primary.longevity_age ?? plan.assumptions.longevity_default}
                  onChange={(event) =>
                    onPlanChange(setPrimaryLongevity(plan, Number(event.target.value)))
                  }
                />
              </td>
            </tr>
            {partner ? (
              <tr>
                <td>Spouse / partner</td>
                <td>
                  <input
                    value={plan.household.partner_name ?? partner.name}
                    onChange={(event) => onPlanChange(setPartnerName(plan, event.target.value))}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={partner.current_age}
                    onChange={(event) =>
                      onPlanChange(setPartnerAge(plan, 'current_age', Number(event.target.value)))
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={partner.retirement_age ?? 65}
                    onChange={(event) =>
                      onPlanChange(setPartnerAge(plan, 'retirement_age', Number(event.target.value)))
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={partner.longevity_age ?? plan.assumptions.longevity_default}
                    onChange={(event) =>
                      onPlanChange(setPartnerAge(plan, 'longevity_age', Number(event.target.value)))
                    }
                  />
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Accounts</h2>
        <p className="lede">
          Buckets are summed for the projection. Results stay before tax.
        </p>
        <div className="bucket-grid">
          {BUCKETS.map((bucket) => {
            const value =
              plan.asset_buckets.find((item) => item.type === bucket.type)?.current_value ?? 0
            return (
              <label key={bucket.type} className="text-field">
                <span>{bucket.label}</span>
                <input
                  type="number"
                  value={Math.round(value)}
                  onChange={(event) =>
                    onPlanChange(setBucketValue(plan, bucket.type, Number(event.target.value)))
                  }
                />
              </label>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel__heading-row">
          <h2>Income</h2>
          <div className="inline-actions">
            {INCOME_TYPES.map((item) => (
              <button
                key={item.type}
                type="button"
                className="ghost-button"
                onClick={() => onPlanChange(addIncomeStream(plan, item.type))}
              >
                Add {item.label}
              </button>
            ))}
          </div>
        </div>
        <table className="data-table data-table--edit">
          <thead>
            <tr>
              <th>Type</th>
              <th>Owner</th>
              <th>Annual amount</th>
              <th>Start age</th>
              <th>End age</th>
              <th>Inflation-adjusted</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {plan.income_streams.map((stream) => (
              <tr key={stream.id}>
                <td>{INCOME_TYPES.find((item) => item.type === stream.type)?.label}</td>
                <td>
                  <select
                    value={stream.owner ?? 'primary'}
                    onChange={(event) =>
                      onPlanChange(
                        updateIncomeStream(plan, stream.id, { owner: event.target.value }),
                      )
                    }
                  >
                    <option value="primary">Primary</option>
                    {partner ? <option value="partner">Spouse / partner</option> : null}
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    value={Math.round(stream.annual_amount)}
                    onChange={(event) =>
                      onPlanChange(
                        updateIncomeStream(plan, stream.id, {
                          annual_amount: Number(event.target.value),
                        }),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={stream.start_age}
                    onChange={(event) =>
                      onPlanChange(
                        updateIncomeStream(plan, stream.id, {
                          start_age: Number(event.target.value),
                        }),
                      )
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={stream.end_age ?? ''}
                    placeholder="Life"
                    onChange={(event) =>
                      onPlanChange(
                        updateIncomeStream(plan, stream.id, {
                          end_age: event.target.value === '' ? undefined : Number(event.target.value),
                        }),
                      )
                    }
                  />
                </td>
                <td>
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
                </td>
                <td>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => onPlanChange(removeIncomeStream(plan, stream.id))}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Spending</h2>
        <div className="form-grid">
          <NumberField
            id="baseline-spending"
            label="Current living costs"
            value={plan.spending.baseline_annual}
            min={0}
            step={1000}
            sliderMax={400000}
            prefix="$"
            onChange={(value) => onPlanChange(setBaselineSpending(plan, value))}
          />
          <NumberField
            id="survivor-spending"
            label="Spending after first death"
            value={plan.spending.survivor_spending_percent}
            min={0.4}
            max={1}
            step={0.01}
            percent
            suffix="%"
            hint="Share of household spending that continues after the first spouse dies."
            onChange={(value) => onPlanChange(setSurvivorSpending(plan, value))}
          />
        </div>
        <p className="assumption-note">
          Current living costs are shown in the cash-flow view. Portfolio savings are entered
          separately. Retirement spending is set on the Goals page. All figures are in
          today&apos;s dollars, before tax. Account total:{' '}
          {formatMoneyExact(
            plan.asset_buckets.reduce((sum, bucket) => sum + bucket.current_value, 0),
          )}
          .
        </p>
      </section>
    </div>
  )
}
