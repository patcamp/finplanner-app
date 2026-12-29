import { useRef, useState } from 'react'
import { householdLabel, portfolioValue, retirementSpending } from '../data/defaults'
import { netWorthSummary } from '../engine/balanceSheet'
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
}: ClientsPageProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingDelete, setPendingDelete] = useState<ClientRecord | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <p className="eyebrow">Households</p>
          <h1>Clients</h1>
          <p className="lede">
            Open a household to prepare the meeting, or add a new plan. Work stays in this
            browser and can be exported as JSON.
          </p>
        </div>
        <div className="page__actions">
          <button type="button" className="ghost-button" onClick={onRestoreSample}>
            Restore sample couple
          </button>
          <button type="button" className="ghost-button" onClick={onRestoreHnwSample}>
            Restore high-net-worth sample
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
