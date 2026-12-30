import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const bundled = await readFile('api/chat.js', 'utf8')
const relativeImport = bundled.match(/from\s+['"](\.[^'"]+)['"]/)
if (relativeImport) {
  throw new Error(`The bundled function still has a relative import: ${relativeImport[1]}`)
}

process.env.SUPABASE_URL = 'https://example.supabase.co'
process.env.SUPABASE_PUBLISHABLE_KEY = 'publishable'

const module = await import(pathToFileURL(`${process.cwd()}/api/chat.js`).href)
if (typeof module.default !== 'function') {
  throw new Error('The bundled function did not export a handler.')
}

const response = {
  statusCode: 0,
  body: '',
  status(code) {
    this.statusCode = code
    return this
  },
  setHeader() {},
  send(body) {
    this.body = body
  },
}

await module.default(
  {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { endpoint: 'https://openrouter.ai/api/v1', payload: {} },
  },
  response,
)

if (response.statusCode !== 401) {
  throw new Error(`Expected 401, received ${response.statusCode}: ${response.body}`)
}

const payload = JSON.parse(response.body)
if (payload.error !== 'Sign in to use the hosted assistant.') {
  throw new Error(`Unexpected 401 body: ${response.body}`)
}

console.log('Bundled /api/chat returns 401 JSON without a session.')
