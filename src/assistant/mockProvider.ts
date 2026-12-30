import type { ChatRequest, ChatResponse } from './types'

export function mockChat(request: ChatRequest): ChatResponse {
  const last = request.messages.at(-1)
  const userText = [...request.messages].reverse().find((message) => message.role === 'user')?.content ?? ''
  const toolMessages = request.messages.filter((message) => message.role === 'tool')
  if (toolMessages.length === 0) {
    if (/retire at 62|florida|what-if|what if/i.test(userText)) {
      return {
        model: request.model,
        content: '',
        toolCalls: [
          {
            id: 'call-whatif',
            name: 'run_scenario',
            arguments: JSON.stringify({
              name: 'Retire at 62 and move to Florida',
              retirementAge: 62,
              moveToFlorida: true,
            }),
          },
        ],
      }
    }
    if (/save/i.test(userText)) {
      return {
        model: request.model,
        content: '',
        toolCalls: [
          {
            id: 'call-save',
            name: 'save_scenario',
            arguments: JSON.stringify({
              name: 'Retire at 62 and move to Florida',
              why: 'The household asked to see retirement at 62 with a Florida move.',
              retirementAge: 62,
              moveToFlorida: true,
            }),
          },
        ],
      }
    }
    if (/meeting prep|brief/i.test(userText)) {
      return {
        model: request.model,
        content: '',
        toolCalls: [{ id: 'call-summary', name: 'get_plan_summary', arguments: '{}' }],
      }
    }
    return {
      model: request.model,
      content: '',
      toolCalls: [{ id: 'call-summary', name: 'get_plan_summary', arguments: '{}' }],
    }
  }
  const payload = toolMessages.map((message) => message.content).join('\n')
  const funded = payload.match(/"fundedPercent":\s*(\d+)/)?.[1]
  const spending = payload.match(/"supportedSpending":\s*(\d+)/)?.[1]
  if (last?.role === 'tool' && /save_scenario/.test(toolMessages.map((message) => message.name).join(' '))) {
    return {
      model: request.model,
      content: 'I can save that what-if after you confirm it. The plan engine has not changed the household yet.',
      toolCalls: [],
    }
  }
  return {
    model: request.model,
    content: `The plan engine computed a funded share of ${funded ?? 'unavailable'}% and supported spending of $${spending ?? 'unavailable'}. These figures are computed by the plan engine.`,
    toolCalls: [],
  }
}
