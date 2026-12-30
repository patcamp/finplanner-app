import { z } from 'zod'

export const MEMORY_VERSION = 1

const memoryItemSchema = z.object({
  id: z.string(),
  kind: z.enum(['goal', 'worry', 'family', 'preference', 'decision', 'action', 'scenario_note']),
  text: z.string(),
  scenarioId: z.string().optional(),
  date: z.string().optional(),
  approved: z.boolean(),
})

const memoryBookSchema = z.object({
  version: z.literal(MEMORY_VERSION),
  clients: z.record(
    z.string(),
    z.object({
      items: z.array(memoryItemSchema),
      chat: z.array(
        z.object({
          role: z.enum(['user', 'assistant']),
          text: z.string(),
          drafted: z.boolean(),
          model: z.string().optional(),
          calculations: z
            .array(z.object({ name: z.string(), input: z.string(), output: z.string() }))
            .optional(),
        }),
      ),
      audit: z.array(
        z.object({
          at: z.string(),
          model: z.string(),
          promptSummary: z.string(),
          tools: z.array(z.string()),
        }),
      ),
    }),
  ),
})

export type MemoryItem = z.infer<typeof memoryItemSchema>
export type MemoryBook = z.infer<typeof memoryBookSchema>

const STORAGE_KEY = 'finplanner.memory.v1'

function emptyClient() {
  return { items: [] as MemoryItem[], chat: [], audit: [] }
}

export function emptyMemoryBook(): MemoryBook {
  return { version: MEMORY_VERSION, clients: {} }
}

export function migrateMemory(raw: unknown): MemoryBook {
  if (!raw || typeof raw !== 'object') return emptyMemoryBook()
  const value = raw as { version?: number; clients?: unknown }
  if (value.version === MEMORY_VERSION) {
    const parsed = memoryBookSchema.safeParse(raw)
    return parsed.success ? parsed.data : emptyMemoryBook()
  }
  if (value.version === 0 && value.clients && typeof value.clients === 'object') {
    const clients: MemoryBook['clients'] = {}
    for (const [id, entry] of Object.entries(value.clients as Record<string, { notes?: string[] }>)) {
      clients[id] = {
        items: (entry.notes ?? []).map((text, index) => ({
          id: `migrated-${index}`,
          kind: 'preference',
          text,
          approved: true,
        })),
        chat: [],
        audit: [],
      }
    }
    return { version: MEMORY_VERSION, clients }
  }
  return emptyMemoryBook()
}

export function loadMemory(storage: Pick<Storage, 'getItem'> | null = defaultStorage()): MemoryBook {
  if (!storage) return emptyMemoryBook()
  const raw = storage.getItem(STORAGE_KEY)
  if (!raw) return emptyMemoryBook()
  try {
    return migrateMemory(JSON.parse(raw))
  } catch {
    return emptyMemoryBook()
  }
}

export function saveMemory(book: MemoryBook, storage: Pick<Storage, 'setItem'> | null = defaultStorage()): void {
  storage?.setItem(STORAGE_KEY, JSON.stringify(book))
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function clientMemory(book: MemoryBook, clientId: string) {
  return book.clients[clientId] ?? emptyClient()
}

export function upsertMemoryItem(book: MemoryBook, clientId: string, item: MemoryItem): MemoryBook {
  const current = clientMemory(book, clientId)
  const items = current.items.some((entry) => entry.id === item.id)
    ? current.items.map((entry) => (entry.id === item.id ? item : entry))
    : [...current.items, item]
  return { ...book, clients: { ...book.clients, [clientId]: { ...current, items } } }
}

export function deleteMemoryItem(book: MemoryBook, clientId: string, itemId: string): MemoryBook {
  const current = clientMemory(book, clientId)
  return {
    ...book,
    clients: { ...book.clients, [clientId]: { ...current, items: current.items.filter((item) => item.id !== itemId) } },
  }
}

export function searchMemory(book: MemoryBook, clientId: string, query: string): MemoryItem[] {
  const needle = query.trim().toLowerCase()
  const items = clientMemory(book, clientId).items.filter((item) => item.approved)
  if (!needle) return items
  return items.filter((item) => item.text.toLowerCase().includes(needle) || item.kind.includes(needle))
}

export function appendChat(
  book: MemoryBook,
  clientId: string,
  role: 'user' | 'assistant',
  text: string,
  drafted: boolean,
  extra?: { model?: string; calculations?: Array<{ name: string; input: string; output: string }> },
): MemoryBook {
  const current = clientMemory(book, clientId)
  return {
    ...book,
    clients: {
      ...book.clients,
      [clientId]: { ...current, chat: [...current.chat, { role, text, drafted, ...extra }] },
    },
  }
}

export function clearChat(book: MemoryBook, clientId: string): MemoryBook {
  const current = clientMemory(book, clientId)
  return { ...book, clients: { ...book.clients, [clientId]: { ...current, chat: [] } } }
}

export function appendAudit(
  book: MemoryBook,
  clientId: string,
  entry: MemoryBook['clients'][string]['audit'][number],
): MemoryBook {
  const current = clientMemory(book, clientId)
  return { ...book, clients: { ...book.clients, [clientId]: { ...current, audit: [...current.audit, entry] } } }
}
