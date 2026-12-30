import { useMemo } from 'react'
import { householdLabel } from '../data/defaults'
import { netWorthSummary } from '../engine/balanceSheet'
import { simulatePlan } from '../engine/simulate'
import { formatMoney, formatPercent } from '../lib/format'
import { buildPortalSnapshot, loadPortalVisibility, type PortalSnapshot } from '../portal/visibility'
import type { Plan } from '../types/plan'
import { Card, PageHeader, Stat } from './ui'


const PORTAL_OPTIONS = {
  trials: 40,
  includeDrivers: false,
  includeComparisons: false,
  includeSupportedSpending: false,
  includeCashFlow: false,
} as const

export function ClientPortal({ plan, clientId }: { plan: Plan; clientId: string }) {
  const snapshot = useMemo<PortalSnapshot>(() => {
    const visibility = loadPortalVisibility(clientId)
    const current = simulatePlan(plan, PORTAL_OPTIONS)
    const conservativePlan: Plan = {
      ...plan,
      assumptions: { ...plan.assumptions, real_return: Math.max(0, plan.assumptions.real_return - 0.01) },
    }
    const conservative = simulatePlan(conservativePlan, PORTAL_OPTIONS)
    return buildPortalSnapshot({
      household: householdLabel(plan),
      visibility,
      netWorth: netWorthSummary(plan).netWorth,
      goals: plan.goals.map((goal) => ({ name: goal.name, priority: goal.priority })),
      readiness: current.success_rate,
      scenarios: [
        { name: 'Current plan', fundedShare: current.success_rate },
        { name: 'More conservative return', fundedShare: conservative.success_rate },
      ],
    })
  }, [plan, clientId])

  return (
    <div className="page">
      <PageHeader
        eyebrow="Client portal"
        title={snapshot.household}
        description="This overview shows only what your advisor has chosen to share. It is not investment, tax, or legal advice."
      />
      <div className="stat-grid">
        {snapshot.netWorth != null ? <Stat label="Net worth" value={formatMoney(snapshot.netWorth)} /> : null}
        {snapshot.readiness != null ? (
          <Stat label="Readiness" value={formatPercent(snapshot.readiness)} hint="Share of trials that funded the goals" />
        ) : null}
      </div>
      {snapshot.goals ? (
        <Card label="Goals">
          <p className="eyebrow">Goals</p>
          <ul>
            {snapshot.goals.map((goal) => (
              <li key={goal.name}>
                {goal.name} · {goal.priority}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {snapshot.scenarios ? (
        <Card label="Scenario exploration">
          <p className="eyebrow">Limited scenario exploration</p>
          <ul>
            {snapshot.scenarios.map((scenario) => (
              <li key={scenario.name}>
                {scenario.name}: {formatPercent(scenario.fundedShare)} funded
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <p className="rail-note">Scenario exploration is hidden for this household.</p>
      )}
    </div>
  )
}
