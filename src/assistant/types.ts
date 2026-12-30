export type ProviderId = 'openrouter' | 'groq' | 'gemini' | 'openai_compatible' | 'ollama' | 'practice'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  name?: string
  toolCalls?: ToolCall[]
}

export interface ToolCall {
  id: string
  name: string
  arguments: string
}

export interface ToolDefinition {
  name: string
  description: string
  parameters: Record<string, unknown>
}

export interface ChatRequest {
  model: string
  messages: ChatMessage[]
  tools?: ToolDefinition[]
  stream?: boolean
}

export interface ChatResponse {
  content: string
  toolCalls: ToolCall[]
  model: string
}

export interface ProviderSettings {
  provider: ProviderId
  model: string
  endpoint: string
  useOwnKey: boolean
  hideIdentifiers: boolean
}

export const DEFAULT_SETTINGS: ProviderSettings = {
  provider: 'openrouter',
  model: 'z-ai/glm-5.3:free',
  endpoint: 'https://openrouter.ai/api/v1',
  useOwnKey: false,
  hideIdentifiers: true,
}

export const PROVIDER_CATALOG: Array<{
  id: ProviderId
  label: string
  endpoint: string
  models: string[]
}> = [
  {
    id: 'openrouter',
    label: 'OpenRouter free models',
    endpoint: 'https://openrouter.ai/api/v1',
    models: [
      'z-ai/glm-5.3:free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-super-vl:free',
      'google/gemma-4-26b-a4b-it:free',
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1',
    models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b'],
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: ['gemini-2.0-flash', 'gemini-2.5-flash'],
  },
  {
    id: 'openai_compatible',
    label: 'OpenAI-compatible endpoint',
    endpoint: '',
    models: [],
  },
  {
    id: 'ollama',
    label: 'Local Ollama',
    endpoint: 'http://127.0.0.1:11434/v1',
    models: ['llama3.1', 'qwen2.5'],
  },
  {
    id: 'practice',
    label: 'Practice assistant',
    endpoint: '',
    models: ['practice-mock'],
  },
]
