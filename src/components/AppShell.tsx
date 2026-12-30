import type { ReactNode } from 'react'
import type { AppRoute } from '../hooks/useHashRoute'
import { householdLabel } from '../data/defaults'
import type { Plan } from '../types/plan'

interface AppShellProps {
  route: AppRoute
  plan: Plan | null
  clientId: string | null
  onNavigate: (route: AppRoute) => void
  children: ReactNode
  accountLabel?: string
  onSignIn?: () => void
  onSignOut?: () => void
}

export function AppShell({ route, plan, clientId, onNavigate, children, accountLabel, onSignIn, onSignOut }: AppShellProps) {
  const nav = [
    { id: 'clients', label: 'Clients', enabled: true },
    { id: 'household', label: 'Household', enabled: Boolean(clientId) },
    { id: 'goals', label: 'Goals', enabled: Boolean(clientId) },
    { id: 'plan', label: 'Plan', enabled: Boolean(clientId) },
    { id: 'present', label: 'Present', enabled: Boolean(clientId) },
    { id: 'report', label: 'Report', enabled: Boolean(clientId) },
  ] as const

  return (
    <div className={`app-shell${route.name === 'plan' || route.name === 'present' ? ' app-shell--fit' : ''}`}>
      <header className="topbar no-print">
        <button
          type="button"
          className="wordmark"
          onClick={() => onNavigate({ name: 'clients' })}
        >
          Goals-First Planning
        </button>
        <nav className="topbar__nav" aria-label="Primary">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`topbar__link${route.name === item.id ? ' is-active' : ''}`}
              disabled={!item.enabled}
              onClick={() => {
                if (item.id === 'clients') onNavigate({ name: 'clients' })
                else if (clientId) onNavigate({ name: item.id, clientId })
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <p className="topbar__client">
          {plan ? householdLabel(plan) : 'Select a household'}
        </p>
        {onSignIn ? (
          <button type="button" className="text-button" onClick={accountLabel ? onSignOut : onSignIn}>
            {accountLabel ? 'Sign out' : 'Sign in'}
          </button>
        ) : null}
      </header>
      <main className="app-main">{children}</main>
      <nav className="mobile-tabbar no-print" aria-label="Mobile">
        {nav.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-tabbar__link${route.name === item.id ? ' is-active' : ''}`}
            disabled={!item.enabled}
            onClick={() => {
              if (item.id === 'clients') onNavigate({ name: 'clients' })
              else if (clientId) onNavigate({ name: item.id, clientId })
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
