import { describe, expect, it } from 'vitest'
import { createSamplePlan } from '../data/defaults'
import {
  CLIENTS_STORAGE_KEY,
  PLAN_STORAGE_KEY,
  duplicateClient,
  exportClientBook,
  importClientBook,
  loadClientBook,
  saveClientBook,
  type StorageLike,
} from './persistence'

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = { ...initial }
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value
    },
    removeItem: (key) => {
      delete data[key]
    },
  }
}

describe('client persistence', () => {
  it('stores multiple clients and named scenarios', () => {
    const storage = memoryStorage()
    const first = createSamplePlan()
    const second = createSamplePlan()
    second.household.id = 'hh-second'
    second.household.primary_client_name = 'Alex Chen'
    second.scenarios.push({
      id: 'scenario-custom',
      name: 'Keep working to 67',
      type: 'what_if',
      overrides: { retirement_age: 67 },
    })

    saveClientBook(
      {
        version: 2,
        clients: [
          { id: first.household.id, plan: first },
          { id: second.household.id, plan: second },
        ],
        activeClientId: second.household.id,
      },
      storage,
    )

    const loaded = loadClientBook(storage)
    expect(loaded.clients).toHaveLength(2)
    expect(loaded.activeClientId).toBe('hh-second')
    const chen = loaded.clients.find((client) => client.id === 'hh-second')
    expect(chen?.plan.household.primary_client_name).toBe('Alex Chen')
    expect(chen?.plan.scenarios.some((scenario) => scenario.id === 'scenario-custom')).toBe(
      true,
    )
  })

  it('migrates the old single-plan storage key', () => {
    const legacy = createSamplePlan()
    legacy.household.primary_client_name = 'Legacy Client'
    const storage = memoryStorage({
      [PLAN_STORAGE_KEY]: JSON.stringify(legacy),
    })

    const loaded = loadClientBook(storage)
    expect(loaded.clients).toHaveLength(1)
    expect(loaded.clients[0]?.plan.household.primary_client_name).toBe('Legacy Client')
    expect(storage.getItem(CLIENTS_STORAGE_KEY)).toBeTruthy()
  })

  it('round-trips JSON export and import', () => {
    const plan = createSamplePlan()
    const book = {
      version: 2 as const,
      clients: [{ id: plan.household.id, plan }],
      activeClientId: plan.household.id,
    }
    const imported = importClientBook(exportClientBook(book))
    expect(imported.clients[0]?.plan.household.primary_client_name).toBe('Jordan Hale')
    expect(imported.clients[0]?.plan.scenarios.length).toBeGreaterThan(5)
  })

  it('duplicates a household with a new id', () => {
    const plan = createSamplePlan()
    const copy = duplicateClient({ id: plan.household.id, plan })
    expect(copy.id).not.toBe(plan.household.id)
    expect(copy.plan.household.primary_client_name).toContain('copy')
  })
})
