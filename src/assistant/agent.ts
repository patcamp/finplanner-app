import { guardAnswer } from './guard'
import { mockChat } from './mockProvider'
import { buildRedactionMap, redactText, restoreText } from './redact'
import { runTool, type PendingWrite, type ToolContext } from './tools'
import { TOOL_DEFINITIONS } from './tools'
import type { ChatMessage, ChatRequest, ChatResponse, ProviderSettings } from './types'

export interface CalculationStep {
  name: string
  input: string
  output: string
}

export interface AgentResult {
  text: string
  toolsCalled: string[]
  pending: PendingWrite[]
  toolPayloads: string[]
  model: string
  calculations: CalculationStep[]
  practiceFallback: boolean
}

async function callModel(
  settings: ProviderSettings,
  request: ChatRequest,
  ownKey: string | null,
): Promise<ChatResponse> {
  if (settings.provider === 'practice') return mockChat(request)
  const { currentAccessToken } = await import('../cloud/client')
  const token = await currentAccessToken()
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      endpoint: settings.endpoint,
      apiKey: settings.useOwnKey ? ownKey : undefined,
      payload: {
        model: settings.model,
        messages: request.messages.map((message) => ({
          role: message.role,
          content: message.content,
          tool_call_id: message.toolCallId,
          name: message.name,
          tool_calls: message.toolCalls?.map((call) => ({
            id: call.id,
            type: 'function',
            function: { name: call.name, arguments: call.arguments },
          })),
        })),
        tools: TOOL_DEFINITIONS.map((tool) => ({
          type: 'function',
          function: tool,
        })),
      },
    }),
  })
  const payload = (await response.json()) as {
    error?: string
    model?: string
    choices?: Array<{
      message?: {
        content?: string
        tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }>
      }
    }>
  }
  if (!response.ok) {
    throw new Error(payload.error ?? 'The model did not answer.')
  }
  const message = payload.choices?.[0]?.message
  return {
    model: payload.model ?? settings.model,
    content: message?.content ?? '',
    toolCalls:
      message?.tool_calls?.map((call) => ({
        id: call.id,
        name: call.function.name,
        arguments: call.function.arguments,
      })) ?? [],
  }
}

export async function runAssistantTurn(options: {
  settings: ProviderSettings
  ownKey: string | null
  userText: string
  context: ToolContext
  names: string[]
  memoryNotes: string[]
}): Promise<AgentResult> {
  const map = buildRedactionMap(options.settings.hideIdentifiers ? options.names : [])
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You are a planning assistant. Never calculate financial figures yourself. Call tools and use only numbers from tool results. If a figure is missing, say it is not available. This is not investment, tax, or legal advice. Memory: ' +
        options.memoryNotes.join(' | '),
    },
    { role: 'user', content: redactText(options.userText, map) },
  ]
  const toolsCalled: string[] = []
  const toolPayloads: string[] = []
  const calculations: CalculationStep[] = []
  const pending: PendingWrite[] = []
  let answeredBy = options.settings.provider === 'practice' ? 'practice-mock' : options.settings.model
  let practiceFallback = false
  for (let step = 0; step < 4; step += 1) {
    let response: ChatResponse
    try {
      response = await callModel(options.settings, { model: options.settings.model, messages, tools: TOOL_DEFINITIONS }, options.ownKey)
    } catch (caught) {
      if (options.settings.provider === 'practice') throw caught
      practiceFallback = true
      response = mockChat({ model: 'practice-mock', messages, tools: TOOL_DEFINITIONS })
    }
    answeredBy = response.model
    if (response.toolCalls.length === 0) {
      const restored = restoreText(response.content, map)
      const prefix = practiceFallback
        ? 'The hosted models were busy, so the practice assistant answered from the plan engine. '
        : ''
      return {
        text: `${prefix}${guardAnswer(restored, toolPayloads)}`,
        toolsCalled,
        pending,
        toolPayloads,
        model: answeredBy,
        calculations,
        practiceFallback,
      }
    }
    messages.push({ role: 'assistant', content: response.content, toolCalls: response.toolCalls })
    for (const call of response.toolCalls) {
      toolsCalled.push(call.name)
      const outcome = runTool(call.name, call.arguments, options.context)
      if (outcome.pending) pending.push(outcome.pending)
      const payload = JSON.stringify(outcome.result)
      toolPayloads.push(payload)
      calculations.push({ name: call.name, input: call.arguments || '{}', output: payload })
      messages.push({ role: 'tool', content: payload, toolCallId: call.id, name: call.name })
    }
  }
  return {
    text: 'The assistant stopped before it finished. No unsourced figures were added.',
    toolsCalled,
    pending,
    toolPayloads,
    model: answeredBy,
    calculations,
    practiceFallback,
  }
}

export async function probeConnection(settings: ProviderSettings, ownKey: string | null): Promise<string> {
  if (settings.provider === 'practice') return 'The practice assistant is ready. It does not call an outside model.'
  const { currentAccessToken } = await import('../cloud/client')
  const token = await currentAccessToken()
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      endpoint: settings.endpoint,
      apiKey: settings.useOwnKey ? ownKey : undefined,
      payload: { model: settings.model, messages: [{ role: 'user', content: 'Reply with the word ready.' }] },
    }),
  })
  if (response.status === 503) return 'No model key is configured. The rest of the plan still works.'
  if (!response.ok) return 'The connection test did not succeed.'
  return 'The connection test succeeded.'
}
