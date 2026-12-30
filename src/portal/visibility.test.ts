import { describe, expect, it } from 'vitest'
import { buildPortalSnapshot, DEFAULT_PORTAL_VISIBILITY } from './visibility'

describe('portal visibility', () => {
  it('omits fields the advisor has hidden', () => {
    const snapshot = buildPortalSnapshot({
      household: 'Alex Rivera',
      visibility: { ...DEFAULT_PORTAL_VISIBILITY, showNetWorth: false, showScenarios: false },
      netWorth: 1_000_000,
      goals: [{ name: 'Retirement spending', priority: 'need' }],
      readiness: 0.82,
      scenarios: [{ name: 'Current plan', fundedShare: 0.82 }],
    })
    expect(snapshot.netWorth).toBeNull()
    expect(snapshot.scenarios).toBeNull()
    expect(snapshot.goals).toEqual([{ name: 'Retirement spending', priority: 'need' }])
    expect(snapshot.readiness).toBe(0.82)
  })
})
