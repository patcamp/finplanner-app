import { useMemo, useRef, useState } from 'react'
import { householdLabel, portfolioValue, retirementSpending } from '../data/defaults'
import { isDemonstrationPlan } from '../data/demoHouseholds'
import { netWorthSummary } from '../engine/balanceSheet'
import { simulatePlan } from '../engine/simulate'
import { formatMoneyExact } from '../lib/format'
import type { ClientRecord } from '../types/plan'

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
  const readiness = useMemo(() => {
    const next: Record<string, number> = {}
    for (const client of clients) {
      const summary = simulatePlan(client.plan, {
        trials: 40,
        includeDrivers: false,
        includeSupportedSpending: false,
        includeComparisons: false,
        includeCashFlow: false,
      })
      next[client.id] = summary.success_rate
    }
    return next
  }, [clients])

  const investable = clients.reduce((sum, client) => sum + portfolioValue(client.plan), 0)
  const attention = clients.filter((client) => (readiness[client.id] ?? 1) < 0.9)
  const upcoming = [...clients]
    .filter((client) => client.plan.household.meeting_date)
    .sort((a, b) => (a.plan.household.meeting_date ?? '').localeCompare(b.plan.household.meeting_date ?? ''))
    .slice(0, 4)
  const recent = [...clients]
    .sort((a, b) => b.plan.updated_at.localeCompare(a.plan.updated_at))
    .slice(0, 4)

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <p className="eyebrow">Advisor dashboard</p>
          <h1>Clients</h1>
          <p className="lede">
            Demonstration households use synthetic figures. Open a household to prepare the meeting.
            Work stays in this browser unless an advisor is signed in.
          </p>
        </div>
        <div className="page__actions">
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
          <button
            type="button"
            className="ghost-button"
            onClick={() => fileRef.current?.click()}
          >
            Import JSON
          </button>
          <button type="button" className="solid-button" onClick={onCreate}>
            New household
          </button>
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
        </div>
      </div>

      {importError ? <p className="form-error">{importError}</p> : null}

      <section className="dashboard-grid" aria-label="Book summary">
        <article className="dashboard-card">
          <p className="eyebrow">Households</p>
          <p className="metric">{clients.length}</p>
        </article>
        <article className="dashboard-card">
          <p className="eyebrow">Investable assets</p>
          <p className="metric">{formatMoneyExact(investable)}</p>
        </article>
        <article className="dashboard-card">
          <p className="eyebrow">Need attention</p>
          <p className="metric">{attention.length}</p>
          <p className="rail-note">Funded share under 90% on a 40-path planning estimate.</p>
        </article>
        <article className="dashboard-card">
          <p className="eyebrow">Upcoming meetings</p>
          <ul className="dashboard-list">
            {upcoming.map((client) => (
              <li key={client.id}>
                <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                  {householdLabel(client.plan)}
                </button>
                <span>{client.plan.household.meeting_date}</span>
              </li>
            ))}
          </ul>
        </article>
        <article className="dashboard-card">
          <p className="eyebrow">Recently updated</p>
          <ul className="dashboard-list">
            {recent.map((client) => (
              <li key={client.id}>
                <button type="button" className="text-button" onClick={() => onOpen(client.id)}>
                  {householdLabel(client.plan)}
                </button>
                <span>{client.plan.updated_at.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <div className="client-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Household</th>
              <th>Meeting</th>
              <th>Ages</th>
              <th>Investable assets</th>
              <th>Net worth</th>
              <th>Spending goal</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => {
              const primary = client.plan.household.members.find((member) => member.role === 'primary')
              const partner = client.plan.household.members.find((member) => member.role === 'partner')
              return (
                <tr key={client.id}>
                  <td>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onOpen(client.id)}
                    >
                      {householdLabel(client.plan)}
                    </button>
                    {isDemonstrationPlan(client.plan) ? <span className="demo-label">Demonstration</span> : null}
                    {readiness[client.id] != null ? (
                      <span className="rail-note"> {Math.round(readiness[client.id] * 100)}% funded</span>
                    ) : null}
                  </td>
                  <td>{client.plan.household.meeting_date ?? '—'}</td>
                  <td>
                    {primary?.current_age ?? '—'}
                    {partner ? ` / ${partner.current_age}` : ''}
                  </td>
                  <td>{formatMoneyExact(portfolioValue(client.plan))}</td>
                  <td>{formatMoneyExact(netWorthSummary(client.plan).netWorth)}</td>
                  <td>{formatMoneyExact(retirementSpending(client.plan))}</td>
                  <td className="row-actions">
                    <button type="button" className="ghost-button" onClick={() => onOpen(client.id)}>
                      Open
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => onDuplicate(client.id)}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => setPendingDelete(client)}
                    >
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
              {householdLabel(pendingDelete.plan)} and its saved scenarios will be removed
              from this browser.
            </p>
            <div className="page__actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setPendingDelete(null)}
              >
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
