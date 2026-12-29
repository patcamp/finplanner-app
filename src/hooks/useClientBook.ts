import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBlankPlan, createHnwSamplePlan, createSamplePlan } from '../data/defaults'
import {
  duplicateClient,
  exportClientBook,
  importClientBook,
  loadClientBook,
  saveClientBook,
} from '../state/persistence'
import type { ClientBook, Plan } from '../types/plan'

export function useClientBook() {
  const [book, setBook] = useState<ClientBook>(() => loadClientBook())

  useEffect(() => {
    saveClientBook(book)
  }, [book])

  const activeClient = useMemo(() => {
    return (
      book.clients.find((client) => client.id === book.activeClientId) ?? book.clients[0] ?? null
    )
  }, [book])

  const updatePlan = (clientId: string, plan: Plan) => {
    setBook((current) => ({
      ...current,
      activeClientId: clientId,
      clients: current.clients.map((client) =>
        client.id === clientId ? { ...client, plan } : client,
      ),
    }))
  }

  const openClient = useCallback((clientId: string) => {
    setBook((current) =>
      current.activeClientId === clientId ? current : { ...current, activeClientId: clientId },
    )
  }, [])

  const createClient = () => {
    const plan = createBlankPlan()
    const id = plan.household.id
    setBook((current) => ({
      version: 3,
      clients: [...current.clients, { id, plan }],
      activeClientId: id,
    }))
    return id
  }

  const duplicate = (clientId: string) => {
    const record = book.clients.find((client) => client.id === clientId)
    if (!record) return null
    const copy = duplicateClient(record)
    setBook((current) => ({
      ...current,
      clients: [...current.clients, copy],
      activeClientId: copy.id,
    }))
    return copy.id
  }

  const remove = (clientId: string) => {
    setBook((current) => {
      const clients = current.clients.filter((client) => client.id !== clientId)
      if (clients.length === 0) {
        const plan = createSamplePlan()
        return {
          version: 3,
          clients: [{ id: plan.household.id, plan }],
          activeClientId: plan.household.id,
        }
      }
      return {
        ...current,
        clients,
        activeClientId:
          current.activeClientId === clientId ? clients[0].id : current.activeClientId,
      }
    })
  }

  const restoreSample = () => {
    const plan = createSamplePlan()
    setBook((current) => {
      const withoutSample = current.clients.filter(
        (client) => client.plan.household.primary_client_name !== 'Jordan Hale',
      )
      return {
        version: 3,
        clients: [{ id: plan.household.id, plan }, ...withoutSample],
        activeClientId: plan.household.id,
      }
    })
    return plan.household.id
  }

  const restoreHnwSample = () => {
    const plan = createHnwSamplePlan()
    setBook((current) => {
      const withoutSample = current.clients.filter(
        (client) => client.plan.household.id !== plan.household.id,
      )
      return {
        version: 3,
        clients: [{ id: plan.household.id, plan }, ...withoutSample],
        activeClientId: plan.household.id,
      }
    })
    return plan.household.id
  }

  const exportJson = () => exportClientBook(book)

  const importJson = (raw: string) => {
    const imported = importClientBook(raw)
    if (imported.clients.length === 0) {
      throw new Error('The file did not contain any households.')
    }
    setBook({
      ...imported,
      activeClientId: imported.activeClientId ?? imported.clients[0].id,
    })
  }

  return {
    book,
    activeClient,
    updatePlan,
    openClient,
    createClient,
    duplicate,
    remove,
    restoreSample,
    restoreHnwSample,
    exportJson,
    importJson,
  }
}
