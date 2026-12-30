export type AuditAction = 'sign_in' | 'plan_change' | 'visibility_change'

export interface AuditEvent {
  action: AuditAction
  clientId?: string
  detail: string
  at: string
}

const STORAGE_KEY = 'finplanner.audit.events'

function storage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage
}

export function loadAuditEvents(): AuditEvent[] {
  try {
    const raw = storage()?.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AuditEvent[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function recordAuditEvent(event: Omit<AuditEvent, 'at'>): void {
  const next = [{ ...event, at: new Date().toISOString() }, ...loadAuditEvents()].slice(0, 50)
  storage()?.setItem(STORAGE_KEY, JSON.stringify(next))
}
