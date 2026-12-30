import { useEffect, useMemo, useState } from 'react'
import {
  REAL_RETURN_EXPLANATION,
  householdLabel,
  portfolioValue,
  primaryMember,
  retirementGoal,
  retirementSpending,
} from '../data/defaults'
import { COMPARISON_PICKER_IDS, STRESS_SCENARIO_IDS } from '../data/scenarios'
import { readSimulationCache, simulatePlanCached, simulationCacheKey } from '../engine/simulationCache'
import { findScenario } from '../engine/scenarios'
import { supportedSpendingLabel } from '../lib/copy'
import { formatMoney, formatMoneyExact, formatPercent, formatSignedMoney, formatSignedPoints } from '../lib/format'
import {
  resetAssumptions,
  setAnnualSavings,
  setAssumption,
  setPortfolio,
  setRetirementAge,
  setRetirementSpending,
  setSurvivorSpending,
} from '../state/planUpdates'
import type { Plan, Scenario } from '../types/plan'
import type { ResultSummary, StrategyComparisonRow } from '../types/result'
import { AssistantPanel } from './AssistantPanel'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { FanChart } from './FanChart'
import { NumberField } from './NumberField'

type WorkspaceTab =
  | 'projection'
  | 'cashflow'
  | 'strategies'
  | 'estate'
  | 'scenarios'
  | 'stress'
  | 'tax'

interface PlanWorkspaceProps {
  plan: Plan
  result: ResultSummary | null
  pending: boolean
  spendingReady: boolean
  onPlanChange: (plan: Plan) => void
  onPresent: () => void
  onReport: () => void
}

const LIVE_OPTIONS = {
  includeDrivers: false,
  includeComparisons: false,
} as const

function currentComparisonRow(rows: StrategyComparisonRow[]): StrategyComparisonRow | undefined {
  return rows.find((row) => row.name.startsWith('Current plan')) ?? rows[0]
}

function StrategyTable({
  title,
  rows,
}: {
  title: string
  rows: StrategyComparisonRow[]
}) {
  const current = currentComparisonRow(rows)
  return (
    <>
      <h3>{title}</h3>
      <table className="data-table data-table--dense">
        <thead>
          <tr>
            <th>Approach</th>
            <th>Lifetime taxes</th>
            <th>Ending wealth</th>
            <th>Funded</th>
            <th>To heirs</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isCurrent = row === current
            return (
              <tr key={row.id} className={isCurrent ? 'is-current' : undefined}>
                <td>{row.name}</td>
                <td>
                  {isCurrent || !current
                    ? formatMoney(row.lifetime_taxes)
                    : formatSignedMoney(row.lifetime_taxes - current.lifetime_taxes)}
                </td>
                <td>
                  {isCurrent || !current
                    ? formatMoney(row.ending_after_tax_wealth)
                    : formatSignedMoney(row.ending_after_tax_wealth - current.ending_after_tax_wealth)}
                </td>
                <td>
                  {isCurrent || !current
                    ? `${Math.round(row.funded_share * 100)}%`
                    : formatSignedPoints(row.funded_share - current.funded_share)}
                </td>
                <td>
                  {isCurrent || !current
                    ? formatMoney(row.after_tax_estate_to_heirs)
                    : formatSignedMoney(row.after_tax_estate_to_heirs - current.after_tax_estate_to_heirs)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

export function PlanWorkspace({
  plan,
  result,
  pending,
  spendingReady,
  onPlanChange,
  onPresent,
  onReport,
}: PlanWorkspaceProps) {
  const [tab, setTab] = useState<WorkspaceTab>('projection')
  const mobile = useMediaQuery('(max-width: 767px)')
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [driversOpen, setDriversOpen] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [scenarioResults, setScenarioResults] = useState<Record<string, ResultSummary>>({})
  const [stressId, setStressId] = useState<string>(STRESS_SCENARIO_IDS[0])
  const [strategyResult, setStrategyResult] = useState<ResultSummary | null>(null)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [compareIds, setCompareIds] = useState<string[]>([
    'scenario-base',
    'scenario-retire-earlier',
    'scenario-drop-25',
  ])
  const [builderOpen, setBuilderOpen] = useState(false)
  const [builderName, setBuilderName] = useState('Custom what-if')
  const [builderRetireAge, setBuilderRetireAge] = useState(58)
  const [builderPurchase, setBuilderPurchase] = useState(0)
  const [builderDrop, setBuilderDrop] = useState(0)
  const [builderReturn, setBuilderReturn] = useState(plan.assumptions.real_return)
  const [builderSsAge, setBuilderSsAge] = useState(70)
  const [builderRoth, setBuilderRoth] = useState(plan.roth_conversion.enabled)
  const member = primaryMember(plan)
  const goal = retirementGoal(plan)
  const spending = retirementSpending(plan)

  useEffect(() => {
    if (tab !== 'strategies') return
    let cancelled = false
    const options = { includeDrivers: false, includeComparisons: true }
    const key = simulationCacheKey(plan, undefined, options)
    const cached = readSimulationCache(key)
    if (cached) {
      setStrategyResult(cached)
      return
    }
    simulatePlanCached(plan, options).then((summary) => {
      if (!cancelled) setStrategyResult(summary)
    })
    return () => {
      cancelled = true
    }
  }, [plan, tab])

  useEffect(() => {
    if (tab !== 'scenarios' && tab !== 'stress') return
    let cancelled = false
    const ids = tab === 'stress' ? ['scenario-base', stressId] : compareIds

    ids.forEach((id) => {
      const scenario = findScenario(plan, id)
      const key = simulationCacheKey(plan, scenario, LIVE_OPTIONS)
      const cached = readSimulationCache(key)
      if (cached) {
        setScenarioResults((current) => ({ ...current, [id]: cached }))
        return
      }
      simulatePlanCached(plan, LIVE_OPTIONS, scenario).then((summary) => {
        if (!cancelled) {
          setScenarioResults((current) => ({ ...current, [id]: summary }))
        }
      })
    })

    return () => {
      cancelled = true
    }
  }, [plan, tab, stressId, compareIds])

  const comparisonRows = useMemo(() => {
    return compareIds.map((id) => ({
      scenario: findScenario(plan, id),
      result: scenarioResults[id],
    }))
  }, [plan, scenarioResults, compareIds])

  const baseResult = scenarioResults['scenario-base'] ?? result
  const stressScenario = findScenario(plan, stressId)
  const stressResult = scenarioResults[stressId]
  const basisLabel = plan.tax.display_basis === 'before_tax' ? 'Before tax' : 'After tax'

  if (!result) {
    return <div className="workspace workspace--loading">Preparing the plan…</div>
  }

  const estateTotal = Math.max(
    1,
    result.estate.heirsNet + result.estate.charity + result.estate.totalTax,
  )

  return (
    <div className="workspace">
      <div className="workspace__bar">
        <div>
          <p className="eyebrow">{householdLabel(plan)}</p>
          <h1>{goal?.name ?? 'Retirement lifestyle'}</h1>
        </div>
        {mobile ? (
          <label className="plan-section-picker">
            Plan section
            <select
              aria-label="Plan section"
              value={tab}
              onChange={(event) => setTab(event.target.value as WorkspaceTab)}
            >
              <option value="projection">Projection</option>
              <option value="cashflow">Cash flow</option>
              <option value="strategies">Strategies</option>
              <option value="estate">Estate</option>
              <option value="scenarios">Scenarios</option>
              <option value="stress">Stress</option>
              <option value="tax">Tax</option>
            </select>
          </label>
        ) : (
        <div className="workspace__tabs" role="tablist">
          {(
            [
              ['projection', 'Projection'],
              ['cashflow', 'Cash flow'],
              ['strategies', 'Strategies'],
              ['estate', 'Estate'],
              ['scenarios', 'Scenarios'],
              ['stress', 'Stress'],
              ['tax', 'Tax'],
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
        )}
        <div className="workspace__actions">
          <button type="button" className="ghost-button" onClick={onReport}>
            Report
          </button>
          <button type="button" className="ghost-button" onClick={() => setAssistantOpen(true)}>
            Assistant
          </button>
          <button type="button" className="solid-button" onClick={onPresent}>
            Present
          </button>
        </div>
      </div>

      {mobile ? (
        <button type="button" className="adjust-plan-button" onClick={() => setAdjustOpen(true)}>
          Adjust plan
        </button>
      ) : null}
      <div className="workspace__body">
        <aside className={`workspace__rail${mobile ? ' workspace__rail--sheet' : ''}${adjustOpen ? ' is-open' : ''}`}>
          {mobile ? (
            <div className="adjust-sheet__header">
              <strong>Adjust plan</strong>
              <button type="button" className="text-button" onClick={() => setAdjustOpen(false)}>
                Done
              </button>
            </div>
          ) : null}
          <NumberField
            compact
            id="rail-portfolio"
            label="Investable assets"
            value={Math.round(portfolioValue(plan))}
            min={0}
            step={10000}
            sliderMax={Math.max(3_000_000, portfolioValue(plan) * 1.25)}
            prefix="$"
            onChange={(value) => onPlanChange(setPortfolio(plan, value))}
          />
          <NumberField
            compact
            id="rail-savings"
            label="Annual savings"
            value={plan.annual_savings}
            min={0}
            step={1000}
            sliderMax={150000}
            prefix="$"
            onChange={(value) => onPlanChange(setAnnualSavings(plan, value))}
          />
          <NumberField
            compact
            id="rail-spending"
            label="Retirement spending"
            value={spending}
            min={0}
            step={1000}
            sliderMax={Math.max(300000, spending * 1.5)}
            prefix="$"
            onChange={(value) => onPlanChange(setRetirementSpending(plan, value))}
          />
          <NumberField
            compact
            id="rail-retire"
            label="Retirement age"
            value={member.retirement_age ?? 65}
            min={member.current_age}
            max={80}
            step={1}
            onChange={(value) => onPlanChange(setRetirementAge(plan, value))}
          />
          <NumberField
            compact
            id="rail-survivor"
            label="Spending after first death"
            value={plan.spending.survivor_spending_percent}
            min={0.4}
            max={1}
            step={0.01}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setSurvivorSpending(plan, value))}
          />
          <NumberField
            compact
            id="rail-return"
            label="Illustrative real return"
            value={plan.assumptions.real_return}
            min={0}
            max={0.1}
            step={0.001}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setAssumption(plan, 'real_return', value))}
          />
          <NumberField
            compact
            id="rail-vol"
            label="Volatility"
            value={plan.assumptions.volatility}
            min={0.04}
            max={0.25}
            step={0.005}
            percent
            suffix="%"
            onChange={(value) => onPlanChange(setAssumption(plan, 'volatility', value))}
          />
          <button
            type="button"
            className="text-button"
            onClick={() => onPlanChange(resetAssumptions(plan))}
          >
            Reset illustrative assumptions
          </button>
          <p className="rail-note">
            Today&apos;s dollars, {basisLabel.toLowerCase()}.{' '}
            {pending ? 'Updating…' : '1,000 seeded paths.'}
          </p>
        </aside>

        <section className="workspace__main">
          {tab === 'tax' ? <TaxPanel result={result} /> : null}

          {tab === 'projection' ? (
            <>
              <p className="eyebrow">Base plan · {basisLabel}</p>
              <h2 className="headline">{result.primary_outcome}</h2>
              <p className="funded-line" data-testid="plan-funded-share">
                {Math.round(result.success_rate * 100)}% funded
              </p>
              <div className="headline-metrics">
                <div>
                  <p className="eyebrow">Supported spending</p>
                  <p className="metric" data-testid="plan-supported-spending">
                    {spendingReady ? (
                      <>
                        {supportedSpendingLabel(
                          result.supported_annual_spending,
                          result.supported_spending_above_bound,
                          result.supported_spending_bound,
                        )}
                        <span> / year</span>
                      </>
                    ) : (
                      <span className="metric-skeleton">Calculating…</span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="eyebrow">Spending goal</p>
                  <p className="metric metric--secondary">
                    {formatMoney(result.goal_annual_spending)}
                    <span> / year</span>
                  </p>
                </div>
              </div>
              <p className="support-copy">
                {spendingReady ? result.success_range : 'Calculating supported spending…'}
              </p>
              <div className="readiness" data-testid="retirement-readiness">
                <div className="readiness__meter" aria-hidden="true">
                  <span style={{ width: `${Math.round(result.success_rate * 100)}%` }} />
                </div>
                <p>
                  Retirement readiness: {Math.round(result.success_rate * 100)}% of paths fund the plan
                  through age {result.planning_horizon_age}.
                  {spendingReady
                    ? ` Supported spending is ${supportedSpendingLabel(
                        result.supported_annual_spending,
                        result.supported_spending_above_bound,
                        result.supported_spending_bound,
                      )} against a ${formatMoney(result.goal_annual_spending)} goal.`
                    : ''}
                </p>
                <p className="assumption-note">
                  The middle half of ending wealth runs from {formatMoney(result.ending_range_low)} to{' '}
                  {formatMoney(result.ending_range_high)}. Median ending wealth is{' '}
                  {formatMoney(result.median_path_ending)}.
                </p>
              </div>
              <FanChart
                bands={result.confidence_band}
                trajectory={result.trajectory}
                retirementAge={result.retirement_age}
                compact
              />
              <div className="driver-list">
                <button
                  type="button"
                  className="section-toggle"
                  aria-expanded={driversOpen}
                  onClick={() => setDriversOpen((open) => !open)}
                >
                  What moves the plan
                </button>
                {driversOpen && result.key_drivers.length === 0 ? (
                  <p className="metric-skeleton">Calculating…</p>
                ) : null}
                {driversOpen
                  ? result.key_drivers.map((driver) => (
                      <div key={driver.id} className="driver-row">
                        <strong>{driver.label}</strong>
                        <span>{driver.value}</span>
                        <span className={`impact impact--${driver.impact}`}>{driver.impact}</span>
                        <p>{driver.explanation}</p>
                      </div>
                    ))
                  : null}
              </div>
              <button
                type="button"
                className="section-toggle"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
              >
                Plan details
              </button>
              {detailsOpen ? <p className="assumption-note">{REAL_RETURN_EXPLANATION}</p> : null}
            </>
          ) : null}

          {tab === 'cashflow' ? (
            <div className="cashflow">
              <h2>Yearly cash flow and taxes in today&apos;s dollars</h2>
              <p className="lede">
                Straight-line path. Taxes include federal income tax, state tax, the net
                investment income tax, and Medicare IRMAA. Required distributions and Roth
                conversions are shown when they apply.
              </p>
              <div className="table-scroll">
                <table className="data-table data-table--dense">
                  <thead>
                    <tr>
                      <th>Age</th>
                      <th>Income</th>
                      <th>Spending</th>
                      <th>Withdrawal</th>
                      <th>Tax</th>
                      <th>Gains</th>
                      <th>RMD</th>
                      <th>QCD</th>
                      <th>Roth conversion</th>
                      <th>Ending balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.cash_flow.map((row) => (
                      <tr key={row.age} className={row.survivor ? 'is-survivor' : undefined}>
                        <td>
                          {row.age}
                          {row.survivor ? ' · survivor' : ''}
                        </td>
                        <td>{formatMoneyExact(row.total_income)}</td>
                        <td>{formatMoneyExact(row.living_spending + row.goal_outflows)}</td>
                        <td>{formatMoneyExact(row.portfolio_withdrawal)}</td>
                        <td>{formatMoneyExact(row.total_tax)}</td>
                        <td>{formatMoneyExact(row.realized_gains)}</td>
                        <td>{formatMoneyExact(row.rmd)}</td>
                        <td>{formatMoneyExact(row.qcd)}</td>
                        <td>{formatMoneyExact(row.roth_conversion)}</td>
                        <td>{formatMoneyExact(row.ending_balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'strategies' ? (
            <div className="strategies">
              <h2>Withdrawal order and Roth conversions</h2>
              <p className="lede">
                Lifetime taxes, ending wealth, and the amount to heirs come from the median of the
                1,000 paths, the same paths used for the funded share. The cash-flow table is the
                straight-line path. Each table marks one Current plan row, and every other row is the
                difference from that row.
              </p>
              <StrategyTable title="Withdrawal order" rows={(strategyResult ?? result).withdrawal_comparison} />
              <StrategyTable title="Roth conversions" rows={(strategyResult ?? result).roth_comparison} />
              <p className="lede">
                Each planning row turns on one action. Loss harvesting is measured on paths that
                include down years. Asset location keeps the portfolio return unchanged and taxes
                bond interest according to where the bonds are held. Net unrealized appreciation
                uses the account's employer-stock basis and stored market value.
              </p>
              {(strategyResult ?? result).roth_five_year_warning ? (
                <p className="assumption-note">{(strategyResult ?? result).roth_five_year_warning}</p>
              ) : null}
              <StrategyTable
                title="Planning actions"
                rows={(strategyResult ?? result).planning_comparison ?? []}
              />
              {(strategyResult ?? result).concentrated_hold_ending > 0 ? (
                <p className="assumption-note">
                  Holding the concentrated stock leaves about{' '}
                  {formatMoney((strategyResult ?? result).concentrated_hold_ending)} at the horizon. Selling it down
                  on the planned schedule leaves about{' '}
                  {formatMoney((strategyResult ?? result).concentrated_diversify_ending)}, after capital gains tax.
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'estate' ? (
            <div className="estate">
              <h2>Where the money goes</h2>
              <p className="lede">
                Projected at the second death, after the federal exemption, portability, and
                any state estate tax. Heirs also face income tax on inherited traditional
                retirement accounts under the 10-year rule.
              </p>
              <div className="estate-bars">
                <div>
                  <span>Heirs</span>
                  <i style={{ width: `${(result.estate.heirsNet / estateTotal) * 100}%` }} />
                  <strong>{formatMoney(result.estate.heirsNet)}</strong>
                </div>
                <div>
                  <span>Charity</span>
                  <i
                    className="estate-bars__charity"
                    style={{ width: `${(result.estate.charity / estateTotal) * 100}%` }}
                  />
                  <strong>{formatMoney(result.estate.charity)}</strong>
                </div>
                <div>
                  <span>Taxes</span>
                  <i
                    className="estate-bars__tax"
                    style={{ width: `${(result.estate.totalTax / estateTotal) * 100}%` }}
                  />
                  <strong>{formatMoney(result.estate.totalTax)}</strong>
                </div>
              </div>
              <div className="metric-grid">
                <div>
                  <p className="eyebrow">Taxable estate</p>
                  <p>{formatMoney(result.estate.taxableEstate)}</p>
                </div>
                <div>
                  <p className="eyebrow">Federal exemption available</p>
                  <p>{formatMoney(result.estate.federalExemption)}</p>
                </div>
                <div>
                  <p className="eyebrow">Federal estate tax</p>
                  <p>{formatMoney(result.estate.federalTax)}</p>
                </div>
                <div>
                  <p className="eyebrow">State estate tax</p>
                  <p>
                    {formatMoney(result.estate.stateTax)}
                    {result.estate.nyCliffApplied ? ' · New York cliff' : ''}
                  </p>
                </div>
                <div>
                  <p className="eyebrow">Outside the estate</p>
                  <p>{formatMoney(result.estate.outsideEstate)}</p>
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'scenarios' ? (
            <div className="scenarios" data-testid="scenario-comparison">
              <div className="panel__heading-row">
                <h2>Compare scenarios</h2>
                <button
                  type="button"
                  className="solid-button"
                  onClick={() => setBuilderOpen((open) => !open)}
                >
                  What-if builder
                </button>
              </div>
              <p className="lede">
                Pick two or three scenarios. Household facts stay as entered. The figures below
                change only the assumptions named in each scenario.
              </p>
              <div className="scenario-picker">
                {[
                  ...COMPARISON_PICKER_IDS,
                  ...plan.scenarios
                    .filter((scenario) => scenario.id.startsWith('scenario-custom-'))
                    .map((scenario) => scenario.id),
                ].map((id) => {
                  const scenario = findScenario(plan, id)
                  const selected = compareIds.includes(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`tab${selected ? ' is-active' : ''}`}
                      aria-pressed={selected}
                      onClick={() => {
                        setCompareIds((current) => {
                          if (current.includes(id)) {
                            return current.length === 1 ? current : current.filter((item) => item !== id)
                          }
                          if (current.length >= 3) return [...current.slice(1), id]
                          return [...current, id]
                        })
                      }}
                    >
                      {scenario.name}
                    </button>
                  )
                })}
              </div>
              {builderOpen ? (
                <form
                  className="what-if-builder"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const scenario: Scenario = {
                      id: `scenario-custom-${Date.now()}`,
                      name: builderName.trim() || 'Custom what-if',
                      type: 'what_if',
                      overrides: {
                        retirement_age: builderRetireAge,
                        purchase_amount: builderPurchase > 0 ? builderPurchase : undefined,
                        opening_drawdown: builderDrop > 0 ? builderDrop : undefined,
                        real_return: builderReturn,
                        social_security_claim_age: builderSsAge,
                        roth_conversion_enabled: builderRoth,
                      },
                    }
                    onPlanChange({ ...plan, scenarios: [...plan.scenarios, scenario] })
                    setCompareIds((current) => [...current.filter((id) => id !== 'scenario-base').slice(-1), scenario.id, 'scenario-base'].slice(0, 3))
                    setBuilderOpen(false)
                  }}
                >
                  <label>
                    Name
                    <input value={builderName} onChange={(event) => setBuilderName(event.target.value)} />
                  </label>
                  <label>
                    Retirement age
                    <input
                      type="number"
                      value={builderRetireAge}
                      onChange={(event) => setBuilderRetireAge(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Vacation home
                    <input
                      type="number"
                      value={builderPurchase}
                      onChange={(event) => setBuilderPurchase(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Year-1 market drop
                    <input
                      type="number"
                      step="0.05"
                      value={builderDrop}
                      onChange={(event) => setBuilderDrop(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Real return
                    <input
                      type="number"
                      step="0.005"
                      value={builderReturn}
                      onChange={(event) => setBuilderReturn(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    Social Security age
                    <input
                      type="number"
                      value={builderSsAge}
                      onChange={(event) => setBuilderSsAge(Number(event.target.value))}
                    />
                  </label>
                  <label className="what-if-builder__check">
                    <input
                      type="checkbox"
                      checked={builderRoth}
                      onChange={(event) => setBuilderRoth(event.target.checked)}
                    />
                    Roth conversions
                  </label>
                  <button type="submit" className="solid-button">
                    Add and compare
                  </button>
                </form>
              ) : null}
              <div className="compare-cards">
                {comparisonRows.map(({ scenario, result: row }) => (
                  <article key={scenario.id}>
                    <p className="eyebrow">{scenario.id === 'scenario-base' ? 'Household plan' : 'What-if assumption'}</p>
                    <h3>{scenario.name}</h3>
                    <p className="metric">{row ? `${Math.round(row.success_rate * 100)}%` : '…'}</p>
                    <p>
                      Supported spending{' '}
                      {row
                        ? supportedSpendingLabel(
                            row.supported_annual_spending,
                            row.supported_spending_above_bound,
                            row.supported_spending_bound,
                          )
                        : '…'}
                    </p>
                  </article>
                ))}
              </div>
              {comparisonRows[0]?.result ? (
                <FanChart
                  bands={comparisonRows[0].result.confidence_band}
                  trajectory={comparisonRows[0].result.trajectory}
                  retirementAge={comparisonRows[0].result.retirement_age}
                  overlays={comparisonRows.slice(1).flatMap(({ scenario, result: row }) =>
                    row ? [{ label: scenario.name, bands: row.confidence_band }] : [],
                  )}
                  compact
                />
              ) : (
                <p>Updating the comparison…</p>
              )}
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>Funded</th>
                    <th>Vs first</th>
                    <th>Supported spending</th>
                    <th>Median ending wealth</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(({ scenario, result: row }) => {
                    const anchor = comparisonRows[0]?.result
                    return (
                      <tr key={scenario.id}>
                        <td>{scenario.name}</td>
                        <td>{row ? `${Math.round(row.success_rate * 100)}%` : '…'}</td>
                        <td>
                          {row && anchor
                            ? formatSignedPoints(row.success_rate - anchor.success_rate)
                            : '…'}
                        </td>
                        <td>
                          {row
                            ? supportedSpendingLabel(
                                row.supported_annual_spending,
                                row.supported_spending_above_bound,
                                row.supported_spending_bound,
                              )
                            : '…'}
                        </td>
                        <td>{row ? formatMoney(row.median_path_ending || row.median_ending_value) : '…'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="assumption-note">
                Assumptions changed here are illustrative. Account balances, income, and spending
                already entered for the household are unchanged unless the what-if names them.
              </p>
            </div>
          ) : null}

          {tab === 'stress' ? (
            <div className="behavior">
              <div className="workspace__tabs workspace__tabs--wrap">
                {STRESS_SCENARIO_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`tab${stressId === id ? ' is-active' : ''}`}
                    onClick={() => setStressId(id)}
                  >
                    {findScenario(plan, id).name}
                  </button>
                ))}
              </div>
              <h2>{stressScenario.name}</h2>
              {stressResult && baseResult ? (
                <>
                  <div className="compare-grid">
                    <div>
                      <p className="eyebrow">Base funded share</p>
                      <p className="compare-range">{Math.round(baseResult.success_rate * 100)}%</p>
                    </div>
                    <div>
                      <p className="eyebrow">This case</p>
                      <p className="compare-range">
                        {Math.round(stressResult.success_rate * 100)}%
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Supported spending</p>
                      <p className="compare-range">
                        {formatMoney(baseResult.supported_annual_spending)} →{' '}
                        {formatMoney(stressResult.supported_annual_spending)}
                      </p>
                    </div>
                  </div>
                  <FanChart
                    bands={baseResult.confidence_band}
                    trajectory={baseResult.trajectory}
                    retirementAge={baseResult.retirement_age}
                    overlay={{
                      label: stressScenario.name,
                      bands: stressResult.confidence_band,
                    }}
                    compact
                  />
                  <p className="assumption-note">
                    {stressResult.behavioral_delta?.summary ??
                      'The stressed median is overlaid on the base range.'}
                  </p>
                </>
              ) : (
                <p>Comparing paths…</p>
              )}
            </div>
          ) : null}

          {tab === 'projection' ? (
            <p className="rail-note">
              Real return {formatPercent(plan.assumptions.real_return)} · Inflation{' '}
              {formatPercent(plan.assumptions.inflation)} · Plan through age{' '}
              {result.planning_horizon_age} · Net worth {formatMoney(result.net_worth.netWorth)}
            </p>
          ) : null}
        </section>
      </div>
      {assistantOpen ? (
        <AssistantPanel
          clientId={plan.household.id}
          plan={plan}
          onPlanChange={onPlanChange}
          onOpenComparison={(scenarioId) => {
            setTab('scenarios')
            setCompareIds(['scenario-base', scenarioId])
            setAssistantOpen(false)
          }}
          onClose={() => setAssistantOpen(false)}
        />
      ) : null}
    </div>
  )
}

function TaxPanel({ result }: { result: ResultSummary }) {
  const mobile = useMediaQuery('(max-width: 767px)')
  const rows = result.cash_flow.filter((row) => row.living_spending > 0 || row.total_tax > 0).slice(0, 12)
  const focus = rows.find((row) => row.age === result.retirement_age + 4) ?? rows[0]
  const [yearAge, setYearAge] = useState(focus?.age ?? 0)
  const [allYears, setAllYears] = useState(false)
  const selected = rows.find((row) => row.age === yearAge) ?? focus
  const peak = rows.reduce<(typeof rows)[number] | null>(
    (best, row) => (!best || row.total_tax > best.total_tax ? row : best),
    null,
  )
  const irmaaYears = rows.filter((row) => row.irmaa > 0).length
  const amtYears = rows.filter((row) => row.amt > 0).length
  return (
    <div className="tax-panel">
      <h2>Year-by-year tax detail</h2>
      <p className="lede">
        Each year is a planning version of the federal return, with state tax, Medicare
        surcharges from income two years earlier, and the room left in the current bracket.
      </p>
      {focus ? (
        <div className="metric-grid">
          <div>
            <p className="eyebrow">Age {focus.age} AGI</p>
            <p>{formatMoney(focus.agi)}</p>
          </div>
          <div>
            <p className="eyebrow">Taxable income</p>
            <p>{formatMoney(focus.taxable_income)}</p>
          </div>
          <div>
            <p className="eyebrow">Marginal rate</p>
            <p>{formatPercent(focus.marginal_rate)}</p>
          </div>
          <div>
            <p className="eyebrow">Bracket headroom</p>
            <p>{formatMoney(focus.bracket_headroom)}</p>
          </div>
          <div>
            <p className="eyebrow">IRMAA tier</p>
            <p>{focus.irmaa_tier === 0 ? 'Standard premium' : `Tier ${focus.irmaa_tier}`}</p>
          </div>
        </div>
      ) : null}
      {mobile ? (
        <div className="tax-mobile">
          <div className="metric-grid">
            <div>
              <p className="eyebrow">Lifetime tax</p>
              <p>{formatMoney(result.lifetime_taxes)}</p>
            </div>
            <div>
              <p className="eyebrow">Peak year</p>
              <p>{peak ? `Age ${peak.age} · ${formatMoney(peak.total_tax)}` : '—'}</p>
            </div>
            <div>
              <p className="eyebrow">IRMAA years</p>
              <p>{irmaaYears}</p>
            </div>
            <div>
              <p className="eyebrow">AMT years</p>
              <p>{amtYears}</p>
            </div>
          </div>
          <label className="plan-section-picker">
            Tax year
            <select
              aria-label="Tax year"
              value={selected?.age ?? ''}
              onChange={(event) => setYearAge(Number(event.target.value))}
            >
              {rows.map((row) => (
                <option key={row.age} value={row.age}>
                  Age {row.age}
                </option>
              ))}
            </select>
          </label>
          {selected ? (
            <article className="tax-year-card">
              <h3>Age {selected.age}</h3>
              <p>AGI {formatMoney(selected.agi)}</p>
              <p>Taxable income {formatMoney(selected.taxable_income)}</p>
              <p>Federal tax {formatMoney(selected.federal_tax)}</p>
              <p>State tax {formatMoney(selected.state_tax)}</p>
              <p>AMT {formatMoney(selected.amt)}</p>
              <p>IRMAA {formatMoney(selected.irmaa)}</p>
              <p>Bracket headroom {formatMoney(selected.bracket_headroom)}</p>
              <p>Effective rate {formatPercent(selected.effective_rate)}</p>
            </article>
          ) : null}
          <button type="button" className="secondary-button" onClick={() => setAllYears((open) => !open)}>
            {allYears ? 'Hide all years' : 'All years'}
          </button>
        </div>
      ) : null}
      <div className={`table-scroll${mobile && !allYears ? ' tax-table-desktop-only' : ''}`}>
        <table className="data-table data-table--dense">
          <thead>
            <tr>
              <th>Age</th>
              <th>Filing</th>
              <th>AGI</th>
              <th>Taxable</th>
              <th>Federal</th>
              <th>State</th>
              <th>AMT</th>
              <th>IRMAA</th>
              <th>Headroom</th>
              <th>Effective</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.age}>
                <td>{row.age}</td>
                <td>{row.filing_status === 'married_joint' ? 'Joint' : row.filing_status === 'single' ? 'Single' : row.filing_status}</td>
                <td>{formatMoney(row.agi)}</td>
                <td>{formatMoney(row.taxable_income)}</td>
                <td>{formatMoney(row.federal_tax)}</td>
                <td>{formatMoney(row.state_tax)}</td>
                <td>{formatMoney(row.amt)}</td>
                <td>{formatMoney(row.irmaa)}</td>
                <td>{formatMoney(row.bracket_headroom)}</td>
                <td>{formatPercent(row.effective_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
