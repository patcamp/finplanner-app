import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBlankPlan, createHnwSamplePlan, createSamplePlan } from '../data/defaults'
import { createDemoBookPlans } from '../data/demoHouseholds'
import { addDaysIso, todayIso } from '../lib/dates'
import {
  duplicateClient,
  exportClientBook,
  importClientBook,
  loadClientBook,
  saveClientBook,
} from '../state/persistence'
import type { ClientBook, Plan } from '../types/plan'
import { getSupabase } from '../cloud/client'
import { pullMemory, pullRemoteBook, pushMemory, pushRemoteBook, softDeleteRemoteClient } from '../cloud/remote'
import { mergeClientBooks, shouldOfferImport } from '../cloud/sync'
import { recordAuditEvent } from '../enterprise/audit'

export function useClientBook() {
  const [book, setBook] = useState<ClientBook>(() => loadClientBook())
  const [importPrompt, setImportPrompt] = useState(false)

  useEffect(() => {
    saveClientBook(book)
  }, [book])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return
    const sync = () => {
      void supabase.auth.getSession().then(async ({ data }) => {
        if (!data.session) return
        const remote = await pullRemoteBook()
        if (remote) {
          setBook((current) => mergeClientBooks(current, remote))
        }
        await pullMemory()
        const offered = localStorage.getItem('finplanner.import.offered') === 'yes'
        setImportPrompt(
          shouldOfferImport({
            signedIn: true,
            alreadyOffered: offered,
            localClientCount: loadClientBook().clients.length,
          }),
        )
      })
    }
    sync()
    const { data } = supabase.auth.onAuthStateChange(() => sync())
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return
    const timer = window.setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => {
        if (!data.session) return
        void pushRemoteBook(book).then(() => pushMemory())
      })
    }, 800)
    return () => window.clearTimeout(timer)
  }, [book])

  const activeClient = useMemo(() => {
    return (
      book.clients.find((client) => client.id === book.activeClientId) ?? book.clients[0] ?? null
    )
  }, [book])

  const updatePlan = (clientId: string, plan: Plan) => {
    recordAuditEvent({ action: 'plan_change', clientId, detail: 'Plan updated' })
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
      void softDeleteRemoteClient(clientId)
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
    plan.household.meeting_date = addDaysIso(todayIso(), 7)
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
    plan.household.meeting_date = addDaysIso(todayIso(), 14)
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

  const loadDemoBook = () => {
    const plans = createDemoBookPlans()
    setBook({
      version: 3,
      clients: plans.map((plan) => ({ id: plan.household.id, plan })),
      activeClientId: plans[0]?.household.id ?? null,
    })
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
    loadDemoBook,
    exportJson,
    importJson,
    importPrompt,
    acceptImport: () => {
      localStorage.setItem('finplanner.import.offered', 'yes')
      setImportPrompt(false)
      void pushRemoteBook(book).then(() => pushMemory())
    },
    dismissImport: () => {
      localStorage.setItem('finplanner.import.offered', 'yes')
      setImportPrompt(false)
    },
  }
}
