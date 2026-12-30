import { useEffect, useState } from 'react'
import { loadMeetingFigures, stopBookSimulations, type MeetingFigures } from '../engine/meetingRun'
import { HouseholdOverview } from './HouseholdOverview'
import { RISK_MODELS } from '../data/allocation'
import { partnerMember, primaryMember } from '../data/defaults'
import { netWorthSummary } from '../engine/balanceSheet'
import { formatMoneyExact, formatPercent } from '../lib/format'
import {
  addAccount,
  addIncomeStream,
  addPartner,
  removeAccount,
  removeIncomeStream,
  removePartner,
  setBaselineSpending,
  setCharitablePlan,
  setClientName,
  setCurrentAge,
  setEstateSettings,
  setMeetingDate,
  setPartnerAge,
  setPartnerName,
  setPrimaryLongevity,
  setRetirementAge,
  setRiskModel,
  setRothPlan,
  setSurvivorSpending,
  setTaxSettings,
  setWithdrawalSettings,
  updateAccount,
  updateIncomeStream,
} from '../state/planUpdates'
import type {
  AccountOwner,
  AccountType,
  IncomeType,
  Plan,
  RiskModel,
  StateTaxPreset,
  WithdrawalStrategy,
} from '../types/plan'
import { NumberField } from './NumberField'
import { PortalVisibilityPanel } from './PortalVisibilityPanel'

interface HouseholdPageProps {
  plan: Plan
  clientId: string
  onPlanChange: (plan: Plan) => void
}

type SetupTab = 'people' | 'balance' | 'income' | 'tax' | 'giving'

const ACCOUNT_TYPES: Array<{ type: AccountType; label: string }> = [
  { type: 'taxable', label: 'Taxable brokerage' },
  { type: 'traditional', label: 'Traditional IRA / 401(k)' },
  { type: 'roth', label: 'Roth' },
  { type: 'hsa', label: 'HSA' },
  { type: '529', label: '529' },
  { type: 'cash', label: 'Cash' },
]

const OWNERS: Array<{ id: AccountOwner; label: string }> = [
  { id: 'primary', label: 'Primary' },
  { id: 'spouse', label: 'Spouse' },
  { id: 'joint', label: 'Joint' },
  { id: 'trust', label: 'Trust' },
]

const INCOME_TYPES: Array<{ type: IncomeType; label: string }> = [
  { type: 'salary', label: 'Salary' },
  { type: 'social_security', label: 'Social Security' },
  { type: 'pension', label: 'Pension' },
  { type: 'other', label: 'Other' },
]

export function HouseholdPage({ plan, clientId, onPlanChange }: HouseholdPageProps) {
  const [tab, setTab] = useState<SetupTab>('balance')
  const [figures, setFigures] = useState<MeetingFigures | null>(null)
  const primary = primaryMember(plan)
  const partner = partnerMember(plan)
  const sheet = netWorthSummary(plan)

  useEffect(() => {
    let cancelled = false
    setFigures(null)
    void loadMeetingFigures(plan).then((next) => {
      if (!cancelled) setFigures(next)
    }).catch(() => {
      // Leaving the page stops the background meeting run.
    })
    return () => {
      cancelled = true
      stopBookSimulations()
    }
  }, [plan])

  return (
    <div className="page">
      <HouseholdOverview plan={plan} figures={figures} />
      <div className="page__header">
        <div>
          <p className="eyebrow">Setup</p>
          <h1>Household</h1>
          <p className="lede">
            People, the balance sheet, income, taxes, and giving. Amounts can be typed.
            The projection uses these accounts, not a single blended bucket.
          </p>
        </div>
      </div>

      <div className="workspace__tabs" role="tablist">
        {(
          [
            ['people', 'People'],
            ['balance', 'Balance sheet'],
            ['income', 'Income and spending'],
            ['tax', 'Tax and withdrawals'],
            ['giving', 'Estate and giving'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab${tab === id ? ' is-active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'people' ? (
        <>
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
                {plan.household.members
                  .filter((member) => member.role === 'dependent')
                  .map((member) => (
                    <tr key={member.name}>
                      <td>Family</td>
                      <td>{member.name}</td>
                      <td>{member.current_age}</td>
                      <td>—</td>
                      <td>—</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      {tab === 'balance' ? (
        <>
          <section className="panel">
            <h2>Net worth</h2>
            <div className="metric-grid">
              <div>
                <p className="eyebrow">Net worth</p>
                <p className="metric metric--secondary">{formatMoneyExact(sheet.netWorth)}</p>
              </div>
              <div>
                <p className="eyebrow">Liquid</p>
                <p className="metric metric--secondary">{formatMoneyExact(sheet.liquid)}</p>
              </div>
              <div>
                <p className="eyebrow">Illiquid</p>
                <p className="metric metric--secondary">{formatMoneyExact(sheet.illiquid)}</p>
              </div>
              <div>
                <p className="eyebrow">Inside the estate</p>
                <p className="metric metric--secondary">{formatMoneyExact(sheet.insideEstate)}</p>
              </div>
              <div>
                <p className="eyebrow">Outside the estate</p>
                <p className="metric metric--secondary">{formatMoneyExact(sheet.outsideEstate)}</p>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel__heading-row">
              <h2>Accounts</h2>
              <button type="button" className="ghost-button" onClick={() => onPlanChange(addAccount(plan))}>
                Add account
              </button>
            </div>
            <table className="data-table data-table--edit data-table--dense">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Owner</th>
                  <th>Value</th>
                  <th>Cost basis</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {plan.accounts.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <input
                        value={account.name}
                        onChange={(event) =>
                          onPlanChange(updateAccount(plan, account.id, { name: event.target.value }))
                        }
                      />
                    </td>
                    <td>
                      <select
                        value={account.type}
                        onChange={(event) =>
                          onPlanChange(
                            updateAccount(plan, account.id, {
                              type: event.target.value as AccountType,
                            }),
                          )
                        }
                      >
                        {ACCOUNT_TYPES.map((item) => (
                          <option key={item.type} value={item.type}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={account.owner}
                        onChange={(event) =>
                          onPlanChange(
                            updateAccount(plan, account.id, {
                              owner: event.target.value as AccountOwner,
                            }),
                          )
                        }
                      >
                        {OWNERS.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        value={Math.round(account.current_value)}
                        onChange={(event) =>
                          onPlanChange(
                            updateAccount(plan, account.id, {
                              current_value: Number(event.target.value),
                            }),
                          )
                        }
                      />
                    </td>
                    <td>
                      {account.type === 'taxable' ? (
                        <input
                          type="number"
                          value={Math.round(account.cost_basis ?? 0)}
                          onChange={(event) =>
                            onPlanChange(
                              updateAccount(plan, account.id, {
                                cost_basis: Number(event.target.value),
                              }),
                            )
                          }
                        />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => onPlanChange(removeAccount(plan, account.id))}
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
            <h2>Real estate, business, concentrated stock, and alternatives</h2>
            <table className="data-table data-table--dense">
              <thead>
                <tr>
                  <th>Holding</th>
                  <th>Kind</th>
                  <th>Owner</th>
                  <th>Value</th>
                  <th>Income or calls</th>
                </tr>
              </thead>
              <tbody>
                {plan.real_estate.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.kind === 'rental' ? 'Rental property' : 'Primary residence'}</td>
                    <td>{item.owner}</td>
                    <td>{formatMoneyExact(item.market_value)}</td>
                    <td>
                      {item.kind === 'rental'
                        ? `${formatMoneyExact(item.annual_net_income)} net income`
                        : `${formatPercent(item.appreciation_rate)} appreciation`}
                    </td>
                  </tr>
                ))}
                {plan.businesses.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>Private business</td>
                    <td>{item.owner}</td>
                    <td>{formatMoneyExact(item.market_value)}</td>
                    <td>{formatMoneyExact(item.annual_income)} income</td>
                  </tr>
                ))}
                {plan.concentrated_positions.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>Concentrated stock</td>
                    <td>{item.owner}</td>
                    <td>{formatMoneyExact(item.market_value)}</td>
                    <td>
                      Basis {formatMoneyExact(item.cost_basis)} · sell over {item.diversify_years} years
                    </td>
                  </tr>
                ))}
                {plan.alternatives.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>Private equity</td>
                    <td>{item.owner}</td>
                    <td>{formatMoneyExact(item.nav)}</td>
                    <td>
                      {formatMoneyExact(item.annual_capital_call)} calls ·{' '}
                      {formatMoneyExact(item.unfunded_commitment)} unfunded
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="panel">
            <h2>Insurance and liabilities</h2>
            <table className="data-table data-table--dense">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Owner</th>
                  <th>Amount</th>
                  <th>Rate or premium</th>
                </tr>
              </thead>
              <tbody>
                {plan.insurance.map((policy) => (
                  <tr key={policy.id}>
                    <td>{policy.name}</td>
                    <td>{policy.owner === 'ilit' ? 'ILIT' : policy.owner}</td>
                    <td>
                      {formatMoneyExact(policy.death_benefit)} death benefit ·{' '}
                      {formatMoneyExact(policy.cash_value)} cash value
                    </td>
                    <td>{formatMoneyExact(policy.annual_premium)} premium</td>
                  </tr>
                ))}
                {(plan.liabilities ?? []).map((item, index) => (
                  <tr key={item.id ?? index}>
                    <td>{item.name ?? item.type}</td>
                    <td>{item.type}</td>
                    <td>{formatMoneyExact(item.balance)}</td>
                    <td>{formatPercent(item.rate ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      {tab === 'income' ? (
        <>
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
                sliderMax={800000}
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
                onChange={(value) => onPlanChange(setSurvivorSpending(plan, value))}
              />
            </div>
          </section>
        </>
      ) : null}

      {tab === 'tax' ? (
        <section className="panel">
          <h2>Tax, withdrawals, and portfolio</h2>
          <div className="form-grid">
            <label className="text-field">
              <span>Spending basis</span>
              <select
                value={plan.tax.display_basis}
                onChange={(event) =>
                  onPlanChange(
                    setTaxSettings(plan, {
                      display_basis: event.target.value as Plan['tax']['display_basis'],
                    }),
                  )
                }
              >
                <option value="after_tax">After tax</option>
                <option value="before_tax">Before tax</option>
              </select>
            </label>
            <label className="text-field">
              <span>State tax</span>
              <select
                value={plan.tax.state_preset}
                onChange={(event) =>
                  onPlanChange(
                    setTaxSettings(plan, { state_preset: event.target.value as StateTaxPreset }),
                  )
                }
              >
                <option value="none">No state tax</option>
                <option value="ny_nyc">New York and New York City</option>
                <option value="custom">Custom rate</option>
              </select>
            </label>
            <label className="text-field">
              <span>Withdrawal order</span>
              <select
                value={plan.withdrawals.strategy}
                onChange={(event) =>
                  onPlanChange(
                    setWithdrawalSettings(plan, {
                      strategy: event.target.value as WithdrawalStrategy,
                    }),
                  )
                }
              >
                <option value="conventional">Taxable, then deferred, then Roth</option>
                <option value="proportional">Proportional</option>
                <option value="bracket_fill">Fill a tax bracket</option>
              </select>
            </label>
            <label className="text-field">
              <span>Risk model</span>
              <select
                value={plan.allocation.risk_model}
                onChange={(event) =>
                  onPlanChange(setRiskModel(plan, event.target.value as RiskModel))
                }
              >
                {Object.entries(RISK_MODELS).map(([id, model]) => (
                  <option key={id} value={id}>
                    {model.label} · {formatPercent(model.real_return)} illustrative real return
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="form-grid" style={{ marginTop: 12 }}>
            <label className="text-field">
              <span>Roth conversions</span>
              <select
                value={plan.roth_conversion.enabled ? 'on' : 'off'}
                onChange={(event) =>
                  onPlanChange(setRothPlan(plan, { enabled: event.target.value === 'on' }))
                }
              >
                <option value="off">Off</option>
                <option value="on">Convert up to the chosen bracket</option>
              </select>
            </label>
            <NumberField
              id="roth-start"
              label="Conversion start age"
              value={plan.roth_conversion.start_age}
              min={50}
              max={80}
              onChange={(value) => onPlanChange(setRothPlan(plan, { start_age: value }))}
            />
            <NumberField
              id="roth-end"
              label="Conversion end age"
              value={plan.roth_conversion.end_age}
              min={50}
              max={85}
              onChange={(value) => onPlanChange(setRothPlan(plan, { end_age: value }))}
            />
            <NumberField
              id="state-rate"
              label="Custom state rate"
              value={plan.tax.state_ordinary_rate}
              min={0}
              max={0.15}
              step={0.001}
              percent
              suffix="%"
              onChange={(value) =>
                onPlanChange(
                  setTaxSettings(plan, {
                    state_preset: 'custom',
                    state_ordinary_rate: value,
                    state_ltcg_rate: value,
                  }),
                )
              }
            />
          </div>
          <p className="assumption-note">
            Federal figures use 2026 brackets, the standard deduction, long-term capital gains,
            the 3.8% net investment income tax, Social Security taxation, required distributions,
            and Medicare IRMAA. Advisory fees follow the household fee schedule. Return
            assumptions are illustrative.
          </p>
        </section>
      ) : null}

      {tab === 'giving' ? (
        <section className="panel">
          <h2>Estate and charitable giving</h2>
          <div className="form-grid">
            <label className="text-field">
              <span>Portability of the federal exemption</span>
              <select
                value={plan.estate.portability ? 'yes' : 'no'}
                onChange={(event) =>
                  onPlanChange(setEstateSettings(plan, { portability: event.target.value === 'yes' }))
                }
              >
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label className="text-field">
              <span>State estate tax</span>
              <select
                value={plan.estate.state_estate_tax}
                onChange={(event) =>
                  onPlanChange(
                    setEstateSettings(plan, {
                      state_estate_tax: event.target.value as Plan['estate']['state_estate_tax'],
                    }),
                  )
                }
              >
                <option value="none">None</option>
                <option value="ny">New York, including the cliff</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <NumberField
              id="charity-percent"
              label="Share of the estate to charity"
              value={plan.estate.charity_percent}
              min={0}
              max={0.5}
              step={0.01}
              percent
              suffix="%"
              onChange={(value) => onPlanChange(setEstateSettings(plan, { charity_percent: value }))}
            />
            <NumberField
              id="annual-gifts"
              label="Annual exclusion gifts"
              value={plan.estate.annual_exclusion_gifts}
              min={0}
              step={1000}
              sliderMax={200000}
              prefix="$"
              onChange={(value) =>
                onPlanChange(setEstateSettings(plan, { annual_exclusion_gifts: value }))
              }
            />
            <NumberField
              id="daf"
              label="Donor-advised fund each year"
              value={plan.charitable.daf_annual}
              min={0}
              step={1000}
              sliderMax={200000}
              prefix="$"
              onChange={(value) => onPlanChange(setCharitablePlan(plan, { daf_annual: value }))}
            />
            <NumberField
              id="qcd"
              label="Qualified charitable distribution"
              value={plan.charitable.qcd_annual}
              min={0}
              step={1000}
              sliderMax={111000}
              prefix="$"
              onChange={(value) => onPlanChange(setCharitablePlan(plan, { qcd_annual: value }))}
            />
          </div>
          <label className="text-field" style={{ marginTop: 12 }}>
            <span>Gift appreciated stock to the donor-advised fund</span>
            <select
              value={plan.charitable.daf_appreciated_stock ? 'yes' : 'no'}
              onChange={(event) =>
                onPlanChange(
                  setCharitablePlan(plan, { daf_appreciated_stock: event.target.value === 'yes' }),
                )
              }
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className="text-field" style={{ marginTop: 12 }}>
            <span>Charitable remainder trust</span>
            <select
              value={plan.charitable.crt_enabled ? 'yes' : 'no'}
              onChange={(event) =>
                onPlanChange(setCharitablePlan(plan, { crt_enabled: event.target.value === 'yes' }))
              }
            >
              <option value="no">Off</option>
              <option value="yes">Fund a simple remainder trust</option>
            </select>
          </label>
        </section>
      ) : null}
      <PortalVisibilityPanel clientId={clientId} />
    </div>
  )
}
