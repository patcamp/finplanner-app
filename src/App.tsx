import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthPanel } from './components/AuthPanel'
import { cloudConfigured } from './cloud/config'
import { getSupabase } from './cloud/client'
import { AppShell } from './components/AppShell'
import { ClientsPage } from './components/ClientsPage'
import { GoalsPage } from './components/GoalsPage'
import { HouseholdPage } from './components/HouseholdPage'
import { PlanWorkspace } from './components/PlanWorkspace'
import { PresentMode } from './components/PresentMode'
import { ReportPage } from './components/ReportPage'
import { ClientPortal } from './components/ClientPortal'
import { SettingsPage } from './components/SettingsPage'
import { useClientBook } from './hooks/useClientBook'
import { useHashRoute } from './hooks/useHashRoute'
import { useSimulation } from './hooks/useSimulation'
import { recordAuditEvent } from './enterprise/audit'
import { applyFirmTheme } from './enterprise/theme'

import { MEETING_BASE_OPTIONS, MEETING_SPENDING_OPTIONS, stopBookSimulations } from './engine/meetingRun'

const BASE_OPTIONS = MEETING_BASE_OPTIONS
const DRIVER_OPTIONS = {
  trials: 1,
  includeDrivers: true,
  includeComparisons: false,
  includeSupportedSpending: false,
  includeCashFlow: false,
} as const
const SPENDING_OPTIONS = MEETING_SPENDING_OPTIONS

export default function App() {
  const [route, navigate] = useHashRoute()
  const store = useClientBook()
  const [authOpen, setAuthOpen] = useState(false)
  const [accountEmail, setAccountEmail] = useState<string | null>(null)

  useEffect(() => {
    applyFirmTheme()
  }, [])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setAccountEmail(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setAccountEmail(session?.user.email ?? null)
      if (event === 'SIGNED_IN') recordAuditEvent({ action: 'sign_in', detail: 'Advisor signed in' })
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const clientId =
    route.name === 'clients' || route.name === 'settings' ? store.activeClient?.id ?? null : route.clientId
  const client = store.book.clients.find((item) => item.id === clientId) ?? store.activeClient
  const plan = client?.plan ?? null
  const needsSimulation = route.name === 'plan' || route.name === 'present' || route.name === 'report'
  const { result: headline, pending } = useSimulation(needsSimulation ? plan : null, undefined, BASE_OPTIONS)
  const { result: spending } = useSimulation(needsSimulation ? plan : null, undefined, SPENDING_OPTIONS)
  const { result: detailed } = useSimulation(spending ? plan : null, undefined, DRIVER_OPTIONS)
  const spendingReady = Boolean(spending)
  const result = headline
    ? {
        ...headline,
        key_drivers: detailed?.key_drivers ?? headline.key_drivers,
        supported_annual_spending: spending?.supported_annual_spending ?? headline.supported_annual_spending,
        supported_spending_above_bound:
          spending?.supported_spending_above_bound ?? headline.supported_spending_above_bound,
        supported_spending_bound: spending?.supported_spending_bound ?? headline.supported_spending_bound,
        success_range: spending?.success_range ?? headline.success_range,
      }
    : headline

  useEffect(() => {
    if (needsSimulation) stopBookSimulations()
  }, [needsSimulation])

  const openClient = store.openClient

  useEffect(() => {
    if (route.name !== 'clients' && route.name !== 'settings' && clientId) openClient(clientId)
  }, [clientId, route.name, openClient])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  useEffect(() => {
    const labelTables = () => {
      document.querySelectorAll('table').forEach((table) => {
        const headers = [...table.querySelectorAll('thead th')].map((header) => header.textContent?.trim() ?? '')
        table.querySelectorAll('tbody tr').forEach((row) => {
          ;[...row.children].forEach((cell, index) => {
            if (cell instanceof HTMLElement) {
              cell.dataset.label = headers[index] ?? ''
              cell.querySelectorAll('input, select, textarea').forEach((field) => {
                if (!field.getAttribute('aria-label') && !field.getAttribute('aria-labelledby') && !(field as HTMLInputElement).labels?.length) {
                  field.setAttribute('aria-label', headers[index] || 'Value')
                }
              })
            }
          })
        })
      })
    }
    labelTables()
    const observer = new MutationObserver(labelTables)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [route])

  const missingClient = route.name !== 'clients' && route.name !== 'settings' && !client

  const downloadExport = useCallback(() => {
    const blob = new Blob([store.exportJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'goals-first-planning.json'
    link.click()
    URL.revokeObjectURL(url)
  }, [store])

  const body = useMemo(() => {
    if (route.name === 'settings') {
      return (
        <SettingsPage
          accountLabel={accountEmail ?? undefined}
          onSignIn={cloudConfigured() ? () => setAuthOpen(true) : undefined}
          onSignOut={() => {
            void getSupabase()?.auth.signOut()
          }}
        />
      )
    }

    if (route.name === 'clients' || missingClient || !plan || !client) {
      return (
        <ClientsPage
          clients={store.book.clients}
          onOpen={(id) => {
            store.openClient(id)
            navigate({ name: 'household', clientId: id })
          }}
          onCreate={() => {
            const id = store.createClient()
            navigate({ name: 'household', clientId: id })
          }}
          onDuplicate={(id) => {
            const copyId = store.duplicate(id)
            if (copyId) navigate({ name: 'plan', clientId: copyId })
          }}
          onDelete={store.remove}
          onExport={downloadExport}
          onImport={store.importJson}
          onRestoreSample={() => {
            const id = store.restoreSample()
            navigate({ name: 'plan', clientId: id })
          }}
          onRestoreHnwSample={() => {
            const id = store.restoreHnwSample()
            navigate({ name: 'plan', clientId: id })
          }}
          onLoadDemoBook={() => {
            store.loadDemoBook()
            navigate({ name: 'clients' })
          }}
        />
      )
    }

    const onPlanChange = (next: typeof plan) => store.updatePlan(client.id, next)

    if (route.name === 'household') {
      return <HouseholdPage plan={plan} clientId={client.id} onPlanChange={onPlanChange} />
    }
    if (route.name === 'goals') {
      return <GoalsPage plan={plan} onPlanChange={onPlanChange} />
    }
    if (route.name === 'present') {
      return (
        <PresentMode
          plan={plan}
          baseResult={result}
          spendingReady={spendingReady}
          onPlanChange={onPlanChange}
          onExit={() => navigate({ name: 'plan', clientId: client.id })}
        />
      )
    }
    if (route.name === 'report') {
      return <ReportPage plan={plan} result={result} />
    }
    if (route.name === 'portal') {
      return <ClientPortal plan={plan} clientId={client.id} />
    }
    return (
      <PlanWorkspace
        plan={plan}
        result={result}
        pending={pending}
        spendingReady={spendingReady}
        onPlanChange={onPlanChange}
        onPresent={() => navigate({ name: 'present', clientId: client.id })}
        onReport={() => navigate({ name: 'report', clientId: client.id })}
      />
    )
  }, [route, missingClient, plan, client, store, navigate, result, pending, spendingReady, downloadExport, accountEmail])

  if (route.name === 'present' && plan && client) {
    return body
  }

  return (
    <AppShell
      route={route}
      plan={plan}
      clientId={client?.id ?? null}
      clients={store.book.clients}
      onNavigate={navigate}
      onOpenClient={(id) => {
        store.openClient(id)
        navigate({ name: 'household', clientId: id })
      }}
      accountLabel={accountEmail ?? undefined}
      onSignIn={cloudConfigured() ? () => setAuthOpen(true) : undefined}
      onSignOut={() => {
        void getSupabase()?.auth.signOut()
      }}
    >
      {store.importPrompt ? (
        <div className="auth-panel" role="dialog" aria-label="Import local households">
          <p>Import the households and memory already saved in this browser into your firm?</p>
          <button type="button" className="primary-button" onClick={store.acceptImport}>
            Import
          </button>
          <button type="button" className="text-button" onClick={store.dismissImport}>
            Not now
          </button>
        </div>
      ) : null}
      {authOpen ? <AuthPanel onClose={() => setAuthOpen(false)} /> : null}
      {body}
    </AppShell>
  )
}
