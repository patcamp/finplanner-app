const NUMBER_PATTERN = /\$?\d[\d,]*(?:\.\d+)?%?/g

function normalize(token: string): string {
  return token.replace(/[$,%\s]/g, '')
}

export function sourcedNumbers(toolPayloads: string[]): Set<string> {
  const found = new Set<string>()
  for (const payload of toolPayloads) {
    for (const match of payload.match(NUMBER_PATTERN) ?? []) {
      found.add(normalize(match))
    }
  }
  return found
}

export function unsourcedNumbers(answer: string, toolPayloads: string[]): string[] {
  const sourced = sourcedNumbers(toolPayloads)
  const missing: string[] = []
  for (const match of answer.match(NUMBER_PATTERN) ?? []) {
    const normalized = normalize(match)
    if (normalized.length === 0) continue
    if (!sourced.has(normalized)) missing.push(match)
  }
  return missing
}

export function guardAnswer(answer: string, toolPayloads: string[]): string {
  const missing = unsourcedNumbers(answer, toolPayloads)
  if (missing.length === 0) return answer
  return `${answer}\n\nSome figures in this draft were not returned by the plan engine, so they should not be used: ${missing.join(', ')}. Ask again and the assistant will stay with computed results.`
}
