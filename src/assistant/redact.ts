export interface RedactionMap {
  replacements: Array<{ original: string; placeholder: string }>
}

export function buildRedactionMap(names: string[]): RedactionMap {
  const unique = [...new Set(names.map((name) => name.trim()).filter((name) => name.length > 1))]
  return {
    replacements: unique.map((original, index) => ({
      original,
      placeholder: `Client${index + 1}`,
    })),
  }
}

export function redactText(text: string, map: RedactionMap): string {
  return map.replacements.reduce(
    (current, item) => current.split(item.original).join(item.placeholder),
    text,
  )
}

export function restoreText(text: string, map: RedactionMap): string {
  return [...map.replacements]
    .reverse()
    .reduce((current, item) => current.split(item.placeholder).join(item.original), text)
}
