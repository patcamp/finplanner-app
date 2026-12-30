import { createBlankPlan, createHnwSamplePlan, createSamplePlan } from '../data/defaults'
import { DEFAULT_SCENARIOS } from '../data/scenarios'
import { migratePlanShape } from '../engine/migrate'
import type { ClientBook, ClientRecord, Plan } from '../types/plan'
import { clientBookSchema, planSchema, validationMessage } from './schema'

export const PLAN_STORAGE_KEY = 'finplanner.plan.v1'
export const CLIENTS_STORAGE_KEY = 'finplanner.clients.v2'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

function isPlanShape(value: unknown): value is Plan {
  if (!value || typeof value !== 'object') return false
  const plan = value as Partial<Plan>
  return Boolean(
    plan.household &&
      Array.isArray(plan.household.members) &&
      Array.isArray(plan.goals) &&
      (Array.isArray(plan.asset_buckets) || Array.isArray(plan.accounts)) &&
      plan.assumptions &&
      plan.spending,
  )
}

function isClientBook(value: unknown): value is ClientBook {
  if (!value || typeof value !== 'object') return false
  const book = value as Partial<ClientBook>
  return (book.version === 2 || book.version === 3) && Array.isArray(book.clients)
}

export function normalizePlan(plan: Plan): Plan {
  const sample = createSamplePlan(plan.created_at)
  const scenarios = [
    ...DEFAULT_SCENARIOS.map((scenario) => {
      const existing = plan.scenarios?.find((item) => item.id === scenario.id)
      return existing
        ? { ...scenario, ...existing, overrides: { ...scenario.overrides, ...existing.overrides } }
        : { ...scenario, overrides: { ...scenario.overrides } }
    }),
    ...(plan.scenarios ?? []).filter(
      (scenario) => !DEFAULT_SCENARIOS.some((item) => item.id === scenario.id),
    ),
  ]

  const merged: Plan = {
    ...sample,
    ...plan,
    household: {
      ...sample.household,
      ...plan.household,
      members:
        plan.household.members.length > 0
          ? plan.household.members.map((member) => ({ ...member }))
          : sample.household.members,
    },
    goals: plan.goals.length > 0 ? plan.goals : sample.goals,
    income_streams: Array.isArray(plan.income_streams)
      ? plan.income_streams.map((stream) => ({ ...stream }))
      : [],
    spending: {
      ...sample.spending,
      ...plan.spending,
      survivor_spending_percent:
        plan.spending.survivor_spending_percent ?? sample.spending.survivor_spending_percent,
    },
    asset_buckets:
      plan.asset_buckets?.length > 0 ? plan.asset_buckets : sample.asset_buckets,
    assumptions: { ...sample.assumptions, ...plan.assumptions },
    scenarios,
  }

  return migratePlanShape(merged)
}

function sampleBook(): ClientBook {
  const hale = createSamplePlan()
  const voss = createHnwSamplePlan()
  return {
    version: 3,
    clients: [
      { id: hale.household.id, plan: hale },
      { id: voss.household.id, plan: voss },
    ],
    activeClientId: hale.household.id,
  }
}

function migrateLegacyPlan(storage: StorageLike): ClientBook | null {
  const raw = storage.getItem(PLAN_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isPlanShape(parsed)) return null
    const plan = normalizePlan(parsed)
    const id = plan.household.id || plan.id
    return {
      version: 3,
      clients: [{ id, plan }],
      activeClientId: id,
    }
  } catch {
    return null
  }
}

export function loadClientBook(storage: StorageLike | null = defaultStorage()): ClientBook {
  if (!storage) return sampleBook()
  try {
    const raw = storage.getItem(CLIENTS_STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isClientBook(parsed) && parsed.clients.length > 0) {
        return {
          version: 3,
          clients: parsed.clients
            .filter((client) => client && isPlanShape(client.plan))
            .map((client) => ({
              id: client.id || client.plan.household.id,
              plan: normalizePlan(client.plan),
            })),
          activeClientId: parsed.activeClientId,
        }
      }
    }
    const migrated = migrateLegacyPlan(storage)
    if (migrated) {
      saveClientBook(migrated, storage)
      return migrated
    }
    return sampleBook()
  } catch {
    return sampleBook()
  }
}

export function saveClientBook(
  book: ClientBook,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return
  storage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify({ ...book, version: 3 }))
}

export function exportClientBook(book: ClientBook): string {
  let memory: unknown = undefined
  try {
    const raw = localStorage.getItem('finplanner.memory.v1')
    memory = raw ? JSON.parse(raw) : undefined
  } catch {
    memory = undefined
  }
  return JSON.stringify({ ...book, version: 3, memory }, null, 2)
}

export function importClientBook(raw: string): ClientBook {
  const parsed: unknown = JSON.parse(raw)
  if (parsed && typeof parsed === 'object' && 'memory' in parsed) {
    try {
      localStorage.setItem('finplanner.memory.v1', JSON.stringify((parsed as { memory: unknown }).memory))
    } catch {
      // Memory import is optional. The plan itself can still load.
    }
  }
  const book = clientBookSchema.safeParse(parsed)
  const single = planSchema.safeParse(parsed)
  if (!book.success && !single.success) {
    throw new Error(validationMessage(book.error))
  }
  if (isClientBook(parsed)) {
    return {
      version: 3,
      clients: parsed.clients
        .filter((client) => client && isPlanShape(client.plan))
        .map((client) => ({
          id: client.id || client.plan.household.id,
          plan: normalizePlan(client.plan),
        })),
      activeClientId: parsed.activeClientId,
    }
  }
  if (isPlanShape(parsed)) {
    const plan = normalizePlan(parsed)
    const id = plan.household.id || plan.id
    return { version: 3, clients: [{ id, plan }], activeClientId: id }
  }
  throw new Error('The file is not a recognized planning export.')
}

export function createClientRecord(plan: Plan = createBlankPlan()): ClientRecord {
  return { id: plan.household.id, plan }
}

export function duplicateClient(record: ClientRecord): ClientRecord {
  const now = new Date().toISOString()
  const plan = normalizePlan({
    ...record.plan,
    id: `plan-${Date.now()}`,
    household: {
      ...record.plan.household,
      id: `hh-${Date.now()}`,
      primary_client_name: `${record.plan.household.primary_client_name} copy`,
    },
    created_at: now,
    updated_at: now,
  })
  return { id: plan.household.id, plan }
}

/** Compatibility helpers for the previous single-plan API. */
export function loadStoredPlan(storage: StorageLike | null = defaultStorage()): Plan {
  const book = loadClientBook(storage)
  const active =
    book.clients.find((client) => client.id === book.activeClientId) ?? book.clients[0]
  return active?.plan ?? createSamplePlan()
}

export function savePlan(plan: Plan, storage: StorageLike | null = defaultStorage()): void {
  const book = loadClientBook(storage)
  const id = plan.household.id || plan.id
  const existing = book.clients.findIndex((client) => client.id === id)
  const nextClients =
    existing >= 0
      ? book.clients.map((client, index) => (index === existing ? { id, plan } : client))
      : [...book.clients, { id, plan }]
  saveClientBook({ version: 3, clients: nextClients, activeClientId: id }, storage)
}

export function clearStoredPlan(storage: StorageLike | null = defaultStorage()): void {
  storage?.removeItem(PLAN_STORAGE_KEY)
  storage?.removeItem(CLIENTS_STORAGE_KEY)
}
