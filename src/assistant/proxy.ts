export const MAX_BODY_BYTES = 64_000
export const RATE_LIMIT = 20
export const RATE_WINDOW_MS = 60_000

const hits = new Map<string, number[]>()

export function resetRateLimit(): void {
  hits.clear()
}

export function allowRequest(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < RATE_WINDOW_MS)
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent)
    return false
  }
  recent.push(now)
  hits.set(ip, recent)
  return true
}

export interface ProxyInput {
  ip: string
  bodyText: string
  serverKey?: string
  fetchImpl?: typeof fetch
  requireSession?: boolean
  authorization?: string
  verifySession?: (token: string) => Promise<boolean>
}

export interface ProxyResult {
  status: number
  body: string
  contentType: string
}

export async function verifySupabaseJwt(
  authorization: string | undefined,
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const token = authorization?.replace(/^Bearer\s+/i, '').trim()
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
  if (!token || !url || !key) return false
  const response = await fetchImpl(`${url}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}`, apikey: key },
  })
  return response.ok
}

export async function handleChatProxy(input: ProxyInput): Promise<ProxyResult> {
  if (input.requireSession) {
    const token = input.authorization?.replace(/^Bearer\s+/i, '').trim() ?? ''
    const verify = input.verifySession
    const ok = token && verify ? await verify(token) : false
    if (!ok) {
      return {
        status: 401,
        body: JSON.stringify({ error: 'Sign in to use the hosted assistant.' }),
        contentType: 'application/json',
      }
    }
  }
  if (!allowRequest(input.ip)) {
    return { status: 429, body: JSON.stringify({ error: 'Too many assistant requests. Try again in a minute.' }), contentType: 'application/json' }
  }
  if (input.bodyText.length > MAX_BODY_BYTES) {
    return { status: 413, body: JSON.stringify({ error: 'The assistant request is too large.' }), contentType: 'application/json' }
  }
  let parsed: {
    endpoint?: string
    apiKey?: string
    payload?: unknown
  }
  try {
    parsed = JSON.parse(input.bodyText) as typeof parsed
  } catch {
    return { status: 400, body: JSON.stringify({ error: 'The assistant request could not be read.' }), contentType: 'application/json' }
  }
  const endpoint = (parsed.endpoint ?? '').replace(/\/$/, '')
  if (!endpoint.startsWith('https://') && !endpoint.startsWith('http://127.0.0.1') && !endpoint.startsWith('http://localhost')) {
    return { status: 400, body: JSON.stringify({ error: 'The model endpoint is not allowed.' }), contentType: 'application/json' }
  }
  const payload = (parsed.payload ?? {}) as { model?: string }
  if (!payload.model) {
    payload.model =
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.OPENROUTER_MODEL ||
      'z-ai/glm-5.3:free'
    parsed.payload = payload
  }
  const key = parsed.apiKey || input.serverKey
  if (!key && !endpoint.includes('127.0.0.1') && !endpoint.includes('localhost')) {
    return {
      status: 503,
      body: JSON.stringify({ error: 'No model key is configured. The rest of the plan still works.' }),
      contentType: 'application/json',
    }
  }
  const fetchImpl = input.fetchImpl ?? fetch
  const response = await fetchImpl(`${endpoint}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify(parsed.payload ?? {}),
  })
  const body = await response.text()
  return { status: response.status, body, contentType: response.headers.get('content-type') ?? 'application/json' }
}

export function serverKeyFromEnv(
  env: Record<string, string | undefined> = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env ?? {},
): string | undefined {
  return env.OPENROUTER_API_KEY || env.GROQ_API_KEY || env.GEMINI_API_KEY
}
