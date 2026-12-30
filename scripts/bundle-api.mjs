import { mkdir } from 'node:fs/promises'
import { build } from 'esbuild'

await mkdir('api', { recursive: true })

await build({
  entryPoints: ['server/chat.ts'],
  outfile: 'api/chat.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'info',
})
