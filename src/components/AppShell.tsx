import type { ReactNode } from 'react'
import type { AppRoute } from '../hooks/useHashRoute'
import { householdLabel } from '../data/defaults'
import type { ClientRecord, Plan } from '../types/plan'
import { loadFirmTheme } from '../enterprise/theme'

interface AppShellProps {
  route: AppRoute
  plan: Plan | null
  clientId: string | null
  clients: ClientRecord[]
  onNavigate: (route: AppRoute) => void
  onOpenClient: (clientId: string) => void
  children: ReactNode
  accountLabel?: string
  onSignIn?: () => void
  onSignOut?: () => void
}

export function AppShell({
  route,
  plan,
  clientId,
  clients,
  onNavigate,
  onOpenClient,
  children,
  accountLabel,
  onSignIn,
  onSignOut,
}: AppShellProps) {
  const theme = loadFirmTheme()
  const nav = [
    { id: 'dashboard', label: 'Dashboard', enabled: true },
    { id: 'households', label: 'Households', enabled: true },
    { id: 'household', label: 'Household', enabled: Boolean(clientId) },
    { id: 'plan', label: 'Plan', enabled: Boolean(clientId) },
    { id: 'scenarios', label: 'Scenarios', enabled: Boolean(clientId) },
    { id: 'present', label: 'Present', enabled: Boolean(clientId) },
    { id: 'report', label: 'Reports', enabled: Boolean(clientId) },
    { id: 'portal', label: 'Client portal', enabled: Boolean(clientId) },
    { id: 'settings', label: 'Settings', enabled: true },
  ] as const

  const go = (id: (typeof nav)[number]['id']) => {
    if (id === 'dashboard' || id === 'households') onNavigate({ name: 'clients' })
    else if (id === 'settings') onNavigate({ name: 'settings' })
    else if (id === 'household' && clientId) onNavigate({ name: 'household', clientId })
    else if ((id === 'plan' || id === 'scenarios') && clientId) onNavigate({ name: 'plan', clientId })
    else if (id === 'present' && clientId) onNavigate({ name: 'present', clientId })
    else if (id === 'report' && clientId) onNavigate({ name: 'report', clientId })
    else if (id === 'portal' && clientId) onNavigate({ name: 'portal', clientId })
  }

  const active = (id: (typeof nav)[number]['id']) => {
    if (id === 'dashboard' || id === 'households') return route.name === 'clients' && id === 'dashboard'
    if (id === 'household') return route.name === 'household'
    if (id === 'plan' || id === 'scenarios') return route.name === 'plan'
    if (id === 'report') return route.name === 'report'
    if (id === 'portal') return route.name === 'portal'
    if (id === 'present') return route.name === 'present'
    if (id === 'settings') return route.name === 'settings'
    return false
  }

  const viewLabel =
    route.name === 'household'
      ? 'Household'
      : route.name === 'goals'
        ? 'Goals'
        : route.name === 'plan'
          ? 'Plan'
          : route.name === 'present'
            ? 'Present'
            : route.name === 'report'
              ? 'Report'
              : route.name === 'portal'
                ? 'Client portal'
                : route.name

  const crumb =
    route.name === 'clients'
      ? 'Dashboard'
      : route.name === 'settings'
        ? 'Settings'
        : plan
          ? `${householdLabel(plan)} / ${viewLabel}`
          : viewLabel

  return (
    <div className={`app-shell${route.name === 'plan' || route.name === 'present' ? ' app-shell--fit' : ''}`}>
      <aside className="sidebar no-print">
        <button type="button" className="wordmark" onClick={() => onNavigate({ name: 'clients' })}>
          {theme.logoUrl ? <img src={theme.logoUrl} alt="" className="firm-logo" /> : null}
          {theme.name}
        </button>
        <nav className="sidebar__nav" aria-label="Primary">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar__link${active(item.id) ? ' is-active' : ''}`}
              disabled={!item.enabled}
              onClick={() => go(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <label className="sidebar__switcher">
          Household
          <select
            aria-label="Household switcher"
            value={clientId ?? ''}
            onChange={(event) => {
              if (event.target.value) onOpenClient(event.target.value)
            }}
          >
            <option value="">Select a household</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {householdLabel(client.plan)}
              </option>
            ))}
          </select>
        </label>
        {onSignIn ? (
          <button type="button" className="text-button" onClick={accountLabel ? onSignOut : onSignIn}>
            {accountLabel ? 'Sign out' : 'Sign in'}
          </button>
        ) : null}
      </aside>
      <div className="app-frame">
        <header className="topbar no-print">
          <button type="button" className="wordmark wordmark--mobile" onClick={() => onNavigate({ name: 'clients' })}>
            {theme.name}
          </button>
          <p className="breadcrumb">{crumb}</p>
          <p className="topbar__client">{plan ? householdLabel(plan) : 'Select a household'}</p>
        </header>
        <main className="app-main">{children}</main>
      </div>
      <nav className="mobile-tabbar no-print" aria-label="Mobile">
        {[
          ['dashboard', 'Dashboard'],
          ['household', 'Household'],
          ['plan', 'Plan'],
          ['present', 'Present'],
          ['report', 'Reports'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`mobile-tabbar__link${
              (id === 'dashboard' && route.name === 'clients') || route.name === id ? ' is-active' : ''
            }`}
            disabled={id !== 'dashboard' && !clientId}
            onClick={() => {
              if (id === 'dashboard') onNavigate({ name: 'clients' })
              else if (clientId && id === 'household') onNavigate({ name: 'household', clientId })
              else if (clientId && id === 'plan') onNavigate({ name: 'plan', clientId })
              else if (clientId && id === 'present') onNavigate({ name: 'present', clientId })
              else if (clientId && id === 'report') onNavigate({ name: 'report', clientId })
            }}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
