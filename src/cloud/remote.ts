import { planSchema } from '../state/schema'
import { normalizePlan } from '../state/persistence'
import type { ClientBook, Plan } from '../types/plan'
import { loadMemory, saveMemory, type MemoryBook } from '../assistant/memory'
import { getSupabase } from './client'

async function firmId(): Promise<string | null> {
  const supabase = getSupabase()
  if (!supabase) return null
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return null
  const { data, error } = await supabase
    .from('firm_memberships')
    .select('firm_id')
    .eq('advisor_id', userId)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  return data.firm_id as string
}

export async function pullRemoteBook(): Promise<ClientBook | null> {
  const supabase = getSupabase()
  const firm = await firmId()
  if (!supabase || !firm) return null
  const { data, error } = await supabase
    .from('clients')
    .select('local_id, plan, updated_at')
    .eq('firm_id', firm)
    .is('deleted_at', null)
  if (error || !data) return null
  const clients = data.flatMap((row) => {
    const parsed = planSchema.safeParse(row.plan)
    if (!parsed.success) return []
    const plan = normalizePlan(parsed.data as unknown as Plan)
    return [{ id: row.local_id as string, plan: { ...plan, updated_at: row.updated_at as string } }]
  })
  return { version: 3, clients, activeClientId: clients[0]?.id ?? null }
}

export async function pushRemoteBook(book: ClientBook): Promise<void> {
  const supabase = getSupabase()
  const firm = await firmId()
  if (!supabase || !firm) return
  for (const client of book.clients) {
    const parsed = planSchema.safeParse(client.plan)
    if (!parsed.success) continue
    const { data } = await supabase
      .from('clients')
      .upsert(
        {
          firm_id: firm,
          local_id: client.id,
          plan: parsed.data,
          plan_version: 3,
          updated_at: client.plan.updated_at,
          deleted_at: null,
        },
        { onConflict: 'firm_id,local_id' },
      )
      .select('id')
      .maybeSingle()
    if (!data) continue
    for (const scenario of client.plan.scenarios) {
      await supabase.from('scenarios').upsert(
        {
          firm_id: firm,
          client_id: data.id,
          local_id: scenario.id,
          name: scenario.name,
          scenario,
          updated_at: client.plan.updated_at,
          deleted_at: null,
        },
        { onConflict: 'client_id,local_id' },
      )
    }
  }
}

export async function softDeleteRemoteClient(localId: string): Promise<void> {
  const supabase = getSupabase()
  const firm = await firmId()
  if (!supabase || !firm) return
  await supabase
    .from('clients')
    .update({ deleted_at: new Date().toISOString() })
    .eq('firm_id', firm)
    .eq('local_id', localId)
}

export async function pushMemory(book: MemoryBook = loadMemory()): Promise<void> {
  const supabase = getSupabase()
  const firm = await firmId()
  if (!supabase || !firm) return
  for (const [localClientId, record] of Object.entries(book.clients)) {
    const { data: client } = await supabase
      .from('clients')
      .select('id')
      .eq('firm_id', firm)
      .eq('local_id', localClientId)
      .maybeSingle()
    if (!client) continue
    for (const item of record.items) {
      await supabase.from('assistant_memory').upsert(
        {
          firm_id: firm,
          client_id: client.id,
          scenario_local_id: item.scenarioId ?? null,
          local_id: item.id,
          kind: item.kind,
          body: item.text,
          approved: item.approved,
          occurred_on: item.date ?? null,
          deleted_at: null,
        },
        { onConflict: 'client_id,local_id' },
      )
    }
    const { data: userData } = await supabase.auth.getUser()
    const advisorId = userData.user?.id
    if (record.chat.length > 0) {
      await supabase.from('chat_messages').update({ deleted_at: new Date().toISOString() }).eq('client_id', client.id)
      await supabase.from('chat_messages').insert(
        record.chat.map((message) => ({
          firm_id: firm,
          client_id: client.id,
          role: message.role,
          body: message.text,
          drafted: message.drafted,
        })),
      )
    }
    if (advisorId && record.audit.length > 0) {
      const { count } = await supabase
        .from('ai_audit_log')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', client.id)
      for (const entry of record.audit.slice(count ?? 0)) {
        await supabase.from('ai_audit_log').insert({
          firm_id: firm,
          client_id: client.id,
          advisor_id: advisorId,
          model: entry.model,
          prompt_summary: entry.promptSummary,
          tools: entry.tools,
          created_at: entry.at,
        })
      }
    }
  }
  saveMemory(book)
}

export async function pullMemory(): Promise<void> {
  const supabase = getSupabase()
  const firm = await firmId()
  if (!supabase || !firm) return
  const { data: clients } = await supabase
    .from('clients')
    .select('id, local_id')
    .eq('firm_id', firm)
    .is('deleted_at', null)
  if (!clients) return
  const book = loadMemory()
  for (const client of clients) {
    const { data: items } = await supabase
      .from('assistant_memory')
      .select('local_id, kind, body, approved, scenario_local_id, occurred_on')
      .eq('client_id', client.id)
      .is('deleted_at', null)
    const { data: chat } = await supabase
      .from('chat_messages')
      .select('role, body, drafted')
      .eq('client_id', client.id)
      .is('deleted_at', null)
      .order('created_at')
    const { data: audit } = await supabase
      .from('ai_audit_log')
      .select('created_at, model, prompt_summary, tools')
      .eq('client_id', client.id)
      .order('created_at')
    book.clients[client.local_id as string] = {
      items: (items ?? []).map((item) => ({
        id: item.local_id as string,
        kind: item.kind as MemoryBook['clients'][string]['items'][number]['kind'],
        text: item.body as string,
        approved: Boolean(item.approved),
        scenarioId: (item.scenario_local_id as string | null) ?? undefined,
        date: (item.occurred_on as string | null) ?? undefined,
      })),
      chat: (chat ?? []).map((message) => ({
        role: message.role as 'user' | 'assistant',
        text: message.body as string,
        drafted: Boolean(message.drafted),
      })),
      audit: (audit ?? []).map((entry) => ({
        at: entry.created_at as string,
        model: entry.model as string,
        promptSummary: entry.prompt_summary as string,
        tools: (entry.tools as string[]) ?? [],
      })),
    }
  }
  saveMemory(book)
}
