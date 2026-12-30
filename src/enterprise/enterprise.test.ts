import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_FIRM_THEME, loadFirmTheme, saveFirmTheme } from './theme'
import { loadAuditEvents, recordAuditEvent } from './audit'

const memory = new Map<string, string>()

beforeEach(() => {
  memory.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value)
      },
      removeItem: (key: string) => {
        memory.delete(key)
      },
    },
  })
})

describe('enterprise foundation', () => {
  it('keeps the current firm tokens when no theme is saved', () => {
    expect(loadFirmTheme()).toEqual(DEFAULT_FIRM_THEME)
  })

  it('saves a firm name without changing the default until then', () => {
    saveFirmTheme({ ...DEFAULT_FIRM_THEME, name: 'North Pier Advisors' })
    expect(loadFirmTheme().name).toBe('North Pier Advisors')
    expect(loadFirmTheme().accentColor).toBe(DEFAULT_FIRM_THEME.accentColor)
  })

  it('records sign-in, plan, and visibility events', () => {
    recordAuditEvent({ action: 'sign_in', detail: 'Advisor signed in' })
    recordAuditEvent({ action: 'plan_change', clientId: 'client-1', detail: 'Plan updated' })
    recordAuditEvent({ action: 'visibility_change', clientId: 'client-1', detail: 'Portal visibility updated' })
    expect(loadAuditEvents().map((event) => event.action)).toEqual([
      'visibility_change',
      'plan_change',
      'sign_in',
    ])
  })
})
