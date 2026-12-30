import type { ClientBook, ClientRecord } from '../types/plan'

export interface TimedClient extends ClientRecord {
  updatedAt: string
}

export function clientUpdatedAt(record: ClientRecord): string {
  return record.plan.updated_at || ''
}

export function mergeClientBooks(local: ClientBook, remote: ClientBook): ClientBook {
  const merged = new Map<string, ClientRecord>()
  for (const record of local.clients) merged.set(record.id, record)
  for (const record of remote.clients) {
    const existing = merged.get(record.id)
    if (!existing || clientUpdatedAt(record) >= clientUpdatedAt(existing)) {
      merged.set(record.id, record)
    }
  }
  const clients = [...merged.values()]
  const active =
    (local.activeClientId && clients.some((client) => client.id === local.activeClientId)
      ? local.activeClientId
      : null) ??
    remote.activeClientId ??
    clients[0]?.id ??
    null
  return { version: 3, clients, activeClientId: active }
}

export function shouldOfferImport(options: {
  signedIn: boolean
  alreadyOffered: boolean
  localClientCount: number
}): boolean {
  return options.signedIn && !options.alreadyOffered && options.localClientCount > 0
}
