import { handleChatProxy, serverKeyFromEnv } from '../src/assistant/proxy'

interface VercelRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
  socket?: { remoteAddress?: string }
}

interface VercelResponse {
  status: (code: number) => VercelResponse
  setHeader: (name: string, value: string) => void
  send: (body: string) => void
}

export default async function handler(request: VercelRequest, response: VercelResponse): Promise<void> {
  if (request.method !== 'POST') {
    response.status(405).send(JSON.stringify({ error: 'Use POST.' }))
    return
  }
  const forwarded = request.headers['x-forwarded-for']
  const ip = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0] || request.socket?.remoteAddress || 'unknown'
  const bodyText = typeof request.body === 'string' ? request.body : JSON.stringify(request.body ?? {})
  const result = await handleChatProxy({
    ip,
    bodyText,
    serverKey: serverKeyFromEnv(),
  })
  response.setHeader('content-type', result.contentType)
  response.status(result.status).send(result.body)
}
