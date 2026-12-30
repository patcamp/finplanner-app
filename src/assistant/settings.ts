import { DEFAULT_SETTINGS, type ProviderSettings } from './types'

const SETTINGS_KEY = 'finplanner.assistant.settings.v1'
const KEY_KEY = 'finplanner.assistant.byok.v1'

export function loadSettings(): ProviderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<ProviderSettings>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: ProviderSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function loadOwnKey(): string {
  return localStorage.getItem(KEY_KEY) ?? ''
}

export function saveOwnKey(key: string): void {
  if (!key) localStorage.removeItem(KEY_KEY)
  else localStorage.setItem(KEY_KEY, key)
}
