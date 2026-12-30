import { useEffect, useState } from 'react'
import { loadMeetingFigures, planCacheKey, stopBookSimulations, type MeetingFigures } from '../engine/meetingRun'
import type { ClientRecord } from '../types/plan'

export function useMeetingBook(clients: ClientRecord[]) {
  const [figures, setFigures] = useState<Record<string, MeetingFigures>>({})

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      for (const client of clients) {
        try {
          const next = await loadMeetingFigures(client.plan)
          if (cancelled) return
          setFigures((current) => ({ ...current, [planCacheKey(client.plan)]: next }))
        } catch {
          if (cancelled) return
        }
      }
    }
    void run()
    return () => {
      cancelled = true
      stopBookSimulations()
    }
  }, [clients])

  return (plan: ClientRecord['plan']) => figures[planCacheKey(plan)] ?? null
}
