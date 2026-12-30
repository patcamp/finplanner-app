import { householdLabel, portfolioValue, retirementSpending } from '../data/defaults'
import { netWorthSummary } from '../engine/balanceSheet'
import { fundedStatus, type MeetingFigures } from '../engine/meetingRun'
import { formatMoney, formatMoneyExact } from '../lib/format'
import type { Plan } from '../types/plan'
import { Badge, Card, Skeleton, Stat } from './ui'

export function HouseholdOverview({ plan, figures }: { plan: Plan; figures: MeetingFigures | null }) {
  const sheet = netWorthSummary(plan)
  const groups = [
    ['Taxable', plan.accounts.filter((account) => account.type === 'taxable' || account.type === 'cash')],
    ['Tax-deferred', plan.accounts.filter((account) => account.type === 'traditional')],
    ['Tax-free', plan.accounts.filter((account) => account.type === 'roth' || account.type === 'hsa')],
  ] as const
  const total = Math.max(1, sheet.netWorth)
  const slices = [
    ['Investable', portfolioValue(plan)],
    ['Real estate', plan.real_estate.reduce((sum, item) => sum + item.market_value, 0)],
    ['Business and stock', plan.businesses.reduce((sum, item) => sum + item.market_value, 0) + plan.concentrated_positions.reduce((sum, item) => sum + item.market_value, 0)],
  ] as const

  return (
    <section className="overview" aria-label="Household overview">
      <div className="page__header">
        <div>
          <p className="eyebrow">Household overview</p>
          <h1>{householdLabel(plan)}</h1>
        </div>
        {figures ? (
          <Badge tone={fundedStatus(figures.successRate) === 'On track' ? 'good' : fundedStatus(figures.successRate) === 'Watch' ? 'watch' : 'alert'}>
            {fundedStatus(figures.successRate)} · {Math.round(figures.successRate * 100)}%
          </Badge>
        ) : (
          <Skeleton label="Loading funded status" />
        )}
      </div>
      <div className="dashboard-grid">
        <Stat label="Net worth" value={formatMoney(sheet.netWorth)} />
        <Stat label="Investable assets" value={formatMoney(portfolioValue(plan))} />
        <Stat label="Spending goal" value={formatMoney(retirementSpending(plan))} />
      </div>
      <Card label="Net worth composition">
        <p className="eyebrow">Net worth composition</p>
        <div className="stack-chart" role="img" aria-label="Net worth composition">
          {slices.map(([label, value]) => (
            <div key={label} className="stack-chart__row">
              <span>{label}</span>
              <span className="stack-chart__track">
                <span className="stack-chart__fill" style={{ width: `${Math.max(2, (value / total) * 100)}%` }} />
              </span>
              <span className="num">{formatMoney(value)}</span>
            </div>
          ))}
        </div>
      </Card>
      <div className="dashboard-grid">
        {groups.map(([label, accounts]) => (
          <Card key={label} label={label}>
            <p className="eyebrow">{label}</p>
            {accounts.length === 0 ? <p className="rail-note">None recorded.</p> : null}
            <ul className="dashboard-list">
              {accounts.map((account) => (
                <li key={account.id}>
                  <span>{account.name}</span>
                  <span className="num">{formatMoneyExact(account.current_value)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <Card label="Real estate and insurance">
        <p className="eyebrow">Real estate and insurance</p>
        <ul className="dashboard-list">
          {plan.real_estate.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <span className="num">{formatMoneyExact(item.market_value)}</span>
            </li>
          ))}
          {plan.insurance.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <span className="num">{formatMoneyExact(item.death_benefit)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card label="Goals">
        <p className="eyebrow">Goals</p>
        <ul className="dashboard-list">
          {plan.goals.map((goal) => (
            <li key={goal.id}>
              <span>{goal.name}</span>
              <Badge tone={goal.priority === 'need' ? 'alert' : goal.priority === 'want' ? 'watch' : 'neutral'}>
                {goal.priority === 'need' ? 'Need' : goal.priority === 'want' ? 'Want' : 'Wish'}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
