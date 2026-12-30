import { useMemo, useRef, useState } from 'react'
import { householdLabel, portfolioValue, retirementSpending } from '../data/defaults'
import { isDemonstrationPlan } from '../data/demoHouseholds'
import { netWorthSummary } from '../engine/balanceSheet'
import { attentionReasons, planningMilestones } from '../engine/bookInsights'
import { fundedDistribution, fundedStatus } from '../engine/meetingRun'
import { useMeetingBook } from '../hooks/useMeetingBook'
import { formatShortDate, todayIso } from '../lib/dates'
import { formatMoney, formatMoneyExact } from '../lib/format'
import type { ClientRecord } from '../types/plan'
import { Badge, Card, EmptyState, PageHeader, Skeleton, Stat } from './ui'

interface ClientsPageProps {
  clients: ClientRecord[]
  onOpen: (clientId: string) => void
  onCreate: () => void
  onDuplicate: (clientId: string) => void
  onDelete: (clientId: string) => void
  onExport: () => void
  onImport: (raw: string) => void
  onRestoreSample: () => void
  onRestoreHnwSample: () => void
  onLoadDemoBook: () => void
}

function toneFor(rate: number): 'good' | 'watch' | 'alert' {
  const status = fundedStatus(rate)
  if (status === 'On track') return 'good'
  if (status === 'Watch') return 'watch'
  return 'alert'
}

export function ClientsPage({
  clients,
  onOpen,
  onCreate,
  onDuplicate,
  onDelete,
  onExport,
  onImport,
  onRestoreSample,
  onRestoreHnwSample,
  onLoadDemoBook,
}: ClientsPageProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingDelete, setPendingDelete] = useState<ClientRecord | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const figuresFor = useMeetingBook(clients)
  const today = todayIso()

  const investable = clients.reduce((sum, client) => sum + portfolioValue(client.plan), 0)
  const upcoming = [...clients]
    .filter((client) => (client.plan.household.meeting_date ?? '') >= today)
    .sort((a, b) => (a.plan.household.meeting_date ?? '').localeCompare(b.plan.household.meeting_date ?? ''))
  const overdue = [...clients]
    .filter((client) => {
      const meeting = client.plan.household.meeting_date
      return Boolean(meeting && meeting < today)
    })
    .sort((a, b) => (a.plan.household.meeting_date ?? '').localeCompare(b.plan.household.meeting_date ?? ''))
  const recent = [...clients].sort((a, b) => b.plan.updated_at.localeCompare(a.plan.updated_at)).slice(0, 4)

  const attention = useMemo(() => {
    return clients
      .map((client) => {
        const figures = figuresFor(client.plan)
        return {
          client,
          reasons: attentionReasons(client.plan, figures?.successRate ?? null, today),
        }
      })
      .filter((row) => row.reasons.length > 0)
  }, [clients, figuresFor, today])

  const distribution = fundedDistribution(clients.map((client) => figuresFor(client.plan)?.successRate))
  const fundedReady = clients.length > 0 && distribution.pending === 0

  const milestones = clients
    .flatMap((client) => {
      const next = planningMilestones(client.plan, today)[0]
      return next ? [{ client, item: next }] : []
    })
    .sort((a, b) => a.item.year - b.item.year || householdLabel(a.client.plan).localeCompare(householdLabel(b.client.plan)))

  return (
    <div className="page">
      <PageHeader
        eyebrow="Advisor dashboard"
        title="Book"
        description="Demonstration households use synthetic figures. Open a household to prepare the meeting."
        actions={
          <>
            <button type="button" className="solid-button" onClick={onCreate}>
              New household
            </button>
            <details className="more-menu" onClick={(event) => {
              const target = event.target
              if (target instanceof HTMLElement && target.closest('button')) {
                event.currentTarget.open = false
              }
            }}>
              <summary>More actions</summary>
              <div className="more-menu__panel">
                <button type="button" className="ghost-button" onClick={onRestoreSample}>
                  Restore sample couple
                </button>
                <button type="button" className="ghost-button" onClick={onRestoreHnwSample}>
                  Restore high-net-worth sample
                </button>
                <button type="button" className="ghost-button" onClick={onLoadDemoBook}>
                  Load demonstration book
                </button>
                <button type="button" className="ghost-button" onClick={onExport}>
                  Export JSON
                </button>
                <button type="button" className="ghost-button" onClick={() => fileRef.current?.click()}>
                  Import JSON
                </button>
              </div>
            </details>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                try {
                  onImport(await file.text())
                  setImportError(null)
                } catch (error) {
                  setImportError(error instanceof Error ? error.message : 'Import failed.')
                }
              }}
            />
          </>
        }
      />

      {importError ? <p className="form-error">{importError}</p> : null}

      <section className="dashboard-grid dashboard-grid--stats" aria-label="Book summary">
        <Stat label="Households" value={clients.length} />
        <Stat label="Investable assets" value={formatMoney(investable)} />
        <Card label="Needs attention">
          <p className="eyebrow">Needs attention</p>
          <p className="ui-stat">{attention.length}</p>
          {attention.length === 0 ? (
            <p className="rail-note">No household currently has a planning flag.</p>
          ) : (
            <ul className="dashboard-list">
              {attention.map(({ client, reasons }) => (
                <li key={client.id}>
                  <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                    {householdLabel(client.plan)}
                  </button>
                  <span>{reasons.join(' · ')}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <div className="dashboard-grid">
        <Card label="Funded status">
          <p className="eyebrow">Funded status</p>
          {fundedReady ? (
            <div className="stack-chart" role="img" aria-label="Funded status distribution" data-testid="funded-status">
              {(
                [
                  ['On track', distribution.onTrack],
                  ['Watch', distribution.watch],
                  ['Needs attention', distribution.attention],
                ] as const
              ).map(([label, count]) => (
                <div key={label} className="stack-chart__row">
                  <span>{label}</span>
                  <span className="stack-chart__track">
                    <span
                      className="stack-chart__fill"
                      style={{ width: `${clients.length ? (count / clients.length) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="num">{count}</span>
                </div>
              ))}
            </div>
          ) : (
            <Skeleton label="Loading funded status" />
          )}
        </Card>
        <Card label="AUM by household">
          <p className="eyebrow">AUM by household</p>
          <div className="stack-chart" role="img" aria-label="Investable assets by household">
            {clients.map((client) => {
              const value = portfolioValue(client.plan)
              const max = Math.max(1, ...clients.map((item) => portfolioValue(item.plan)))
              return (
                <div key={client.id} className="stack-chart__row">
                  <span>{householdLabel(client.plan)}</span>
                  <span className="stack-chart__track">
                    <span className="stack-chart__fill" style={{ width: `${(value / max) * 100}%` }} />
                  </span>
                  <span className="num">{formatMoney(value)}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card label="Upcoming meetings">
          <p className="eyebrow">Upcoming meetings</p>
          {upcoming.length === 0 ? <EmptyState title="None scheduled" detail="No meeting is dated after today." /> : null}
          <ul className="dashboard-list">
            {upcoming.map((client) => (
              <li key={client.id}>
                <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                  {householdLabel(client.plan)}
                </button>
                <span>{formatShortDate(client.plan.household.meeting_date)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card label="Overdue follow-ups">
          <p className="eyebrow">Overdue follow-ups</p>
          {overdue.length === 0 ? <EmptyState title="None overdue" detail="No follow-up is past its meeting date." /> : null}
          <ul className="dashboard-list">
            {overdue.map((client) => (
              <li key={client.id}>
                <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                  {householdLabel(client.plan)}
                </button>
                <span>{formatShortDate(client.plan.household.meeting_date)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card label="Milestones">
          <p className="eyebrow">Milestones</p>
          <ul className="dashboard-list">
            {milestones.map(({ client, item }) => (
              <li key={`${client.id}-${item.label}-${item.year}`}>
                <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                  {householdLabel(client.plan)}
                </button>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card label="Recent activity">
        <p className="eyebrow">Recent activity</p>
        <ul className="dashboard-list">
          {recent.map((client) => (
            <li key={client.id}>
              <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                {householdLabel(client.plan)}
              </button>
              <span>{formatShortDate(client.plan.updated_at.slice(0, 10))}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="client-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Household</th>
              <th>Meeting</th>
              <th>Ages</th>
              <th className="num">Investable assets</th>
              <th className="num">Net worth</th>
              <th className="num">Spending goal</th>
              <th className="num">Supported spending</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => {
              const primary = client.plan.household.members.find((member) => member.role === 'primary')
              const partner = client.plan.household.members.find((member) => member.role === 'partner')
              const figures = figuresFor(client.plan)
              return (
                <tr key={client.id}>
                  <td>
                    <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                      {householdLabel(client.plan)}
                    </button>
                    {isDemonstrationPlan(client.plan) ? <span className="demo-label">Demonstration</span> : null}
                    {figures ? (
                      <Badge tone={toneFor(figures.successRate)}>
                        {fundedStatus(figures.successRate)} · {Math.round(figures.successRate * 100)}%
                      </Badge>
                    ) : (
                      <Skeleton label="Loading funded status" />
                    )}
                  </td>
                  <td>{formatShortDate(client.plan.household.meeting_date) || '—'}</td>
                  <td>
                    {primary?.current_age ?? '—'}
                    {partner ? ` / ${partner.current_age}` : ''}
                  </td>
                  <td className="num">{formatMoneyExact(portfolioValue(client.plan))}</td>
                  <td className="num">{formatMoneyExact(netWorthSummary(client.plan).netWorth)}</td>
                  <td className="num">{formatMoneyExact(retirementSpending(client.plan))}</td>
                  <td className="num" data-testid={`dashboard-spending-${client.id}`}>
                    {figures ? formatMoneyExact(figures.supportedSpending) : <Skeleton label="Loading supported spending" />}
                  </td>
                  <td className="row-actions">
                    <button type="button" className="ghost-button" onClick={() => onOpen(client.id)}>
                      Open
                    </button>
                    <button type="button" className="ghost-button" onClick={() => onDuplicate(client.id)}>
                      Duplicate
                    </button>
                    <button type="button" className="ghost-button" onClick={() => setPendingDelete(client)}>
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {pendingDelete ? (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="modal__card">
            <h2 id="delete-title">Delete this household?</h2>
            <p>
              {householdLabel(pendingDelete.plan)} and its saved scenarios will be removed from this browser.
            </p>
            <div className="page__actions">
              <button type="button" className="ghost-button" onClick={() => setPendingDelete(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="solid-button"
                onClick={() => {
                  onDelete(pendingDelete.id)
                  setPendingDelete(null)
                }}
              >
                Delete household
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
