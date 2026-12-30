export interface PortalVisibility {
  showNetWorth: boolean
  showGoals: boolean
  showReadiness: boolean
  showScenarios: boolean
}

export const DEFAULT_PORTAL_VISIBILITY: PortalVisibility = {
  showNetWorth: true,
  showGoals: true,
  showReadiness: true,
  showScenarios: false,
}

const STORAGE_KEY = 'finplanner.portal.visibility'

export function loadPortalVisibility(clientId: string): PortalVisibility {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PORTAL_VISIBILITY }
    const parsed = JSON.parse(raw) as Record<string, Partial<PortalVisibility>>
    return { ...DEFAULT_PORTAL_VISIBILITY, ...parsed[clientId] }
  } catch {
    return { ...DEFAULT_PORTAL_VISIBILITY }
  }
}

export function savePortalVisibility(clientId: string, visibility: PortalVisibility): void {
  let parsed: Record<string, PortalVisibility> = {}
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) parsed = JSON.parse(raw) as Record<string, PortalVisibility>
  } catch {
    parsed = {}
  }
  parsed[clientId] = visibility
  localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
  void import('../enterprise/audit').then(({ recordAuditEvent }) => {
    recordAuditEvent({ action: 'visibility_change', clientId, detail: 'Portal visibility updated' })
  })
}

export interface PortalSnapshot {
  household: string
  netWorth: number | null
  goals: Array<{ name: string; priority: string }> | null
  readiness: number | null
  scenarios: Array<{ name: string; fundedShare: number }> | null
}

export function buildPortalSnapshot(input: {
  household: string
  visibility: PortalVisibility
  netWorth: number
  goals: Array<{ name: string; priority: string }>
  readiness: number
  scenarios: Array<{ name: string; fundedShare: number }>
}): PortalSnapshot {
  return {
    household: input.household,
    netWorth: input.visibility.showNetWorth ? input.netWorth : null,
    goals: input.visibility.showGoals ? input.goals : null,
    readiness: input.visibility.showReadiness ? input.readiness : null,
    scenarios: input.visibility.showScenarios ? input.scenarios : null,
  }
}
