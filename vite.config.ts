import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
function assistantProxy(): Plugin {
  const attach = (server: { middlewares: { use: (path: string, handler: (req: { method?: string; socket: { remoteAddress?: string } }, res: { statusCode: number; setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) => void) => void } }) => {
    server.middlewares.use('/api/chat', (req, res, next) => {
      void import('./src/assistant/proxy.ts').then(({ handleChatProxy, serverKeyFromEnv, verifySupabaseJwt }) => {
        if (req.method === 'GET') {
          res.statusCode = 200
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ configured: Boolean(serverKeyFromEnv()) }))
          return
        }
        if (req.method !== 'POST') {
          next()
          return
        }
        const chunks: Buffer[] = []
        const request = req as typeof req & {
          headers?: { authorization?: string }
          on: (event: string, listener: (chunk: Buffer) => void) => void
        }
        request.on('data', (chunk) => chunks.push(chunk))
        request.on('end', () => {
          const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
          const requireSession = Boolean(env.SUPABASE_URL || env.VITE_SUPABASE_URL)
          void handleChatProxy({
            ip: req.socket.remoteAddress ?? 'local',
            bodyText: Buffer.concat(chunks).toString('utf8'),
            serverKey: serverKeyFromEnv(),
            requireSession,
            authorization: request.headers?.authorization,
            verifySession: (token) => verifySupabaseJwt(`Bearer ${token}`, env),
          }).then((result: { status: number; body: string; contentType: string }) => {
            res.statusCode = result.status
            res.setHeader('content-type', result.contentType)
            res.end(result.body)
          })
        })
      })
    })
  }
  return {
    name: 'assistant-proxy',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

export default defineConfig({
  plugins: [react(), assistantProxy()],
  test: {
    environment: 'node',
    testTimeout: 30_000,
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/tax/**/*.ts'],
      exclude: ['**/*.test.ts', 'src/engine/worker.ts', 'src/engine/trialWorker.ts'],
      thresholds: {
        lines: 90,
        functions: 80,
        'src/engine/**': { lines: 90 },
        'src/tax/**': { lines: 90 },
      },
    },
  },
})
