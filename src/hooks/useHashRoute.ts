import { useEffect, useState } from 'react'

export type AppRoute =
  | { name: 'clients' }
  | { name: 'household'; clientId: string }
  | { name: 'goals'; clientId: string }
  | { name: 'plan'; clientId: string }
  | { name: 'present'; clientId: string }
  | { name: 'report'; clientId: string }
  | { name: 'portal'; clientId: string }
  | { name: 'settings' }

function parseHash(hash: string): AppRoute {
  const path = hash.replace(/^#/, '') || '/clients'
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'settings') return { name: 'settings' }
  if (parts[0] !== 'clients' || parts.length === 1) return { name: 'clients' }
  const clientId = decodeURIComponent(parts[1] ?? '')
  const view = parts[2] ?? 'plan'
  if (view === 'household') return { name: 'household', clientId }
  if (view === 'goals') return { name: 'goals', clientId }
  if (view === 'present') return { name: 'present', clientId }
  if (view === 'report') return { name: 'report', clientId }
  if (view === 'portal') return { name: 'portal', clientId }
  return { name: 'plan', clientId }
}

export function routeToHash(route: AppRoute): string {
  if (route.name === 'clients') return '#/clients'
  if (route.name === 'settings') return '#/settings'
  return `#/clients/${encodeURIComponent(route.clientId)}/${route.name}`
}

export function useHashRoute(): [AppRoute, (route: AppRoute) => void] {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHash(typeof window === 'undefined' ? '#/clients' : window.location.hash),
  )

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    if (!window.location.hash) window.location.hash = '#/clients'
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = (next: AppRoute) => {
    window.location.hash = routeToHash(next)
  }

  return [route, navigate]
}
