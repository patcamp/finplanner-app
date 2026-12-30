export interface FirmTheme {
  name: string
  accentColor: string
  logoUrl: string
}

export const DEFAULT_FIRM_THEME: FirmTheme = {
  name: 'Goals-First Planning',
  accentColor: '#022c58',
  logoUrl: '',
}

const STORAGE_KEY = 'finplanner.firm.theme'

function storage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage
}

export function loadFirmTheme(): FirmTheme {
  try {
    const raw = storage()?.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_FIRM_THEME }
    const parsed = JSON.parse(raw) as Partial<FirmTheme>
    return {
      name: parsed.name?.trim() || DEFAULT_FIRM_THEME.name,
      accentColor: parsed.accentColor?.trim() || DEFAULT_FIRM_THEME.accentColor,
      logoUrl: parsed.logoUrl?.trim() || '',
    }
  } catch {
    return { ...DEFAULT_FIRM_THEME }
  }
}

export function saveFirmTheme(theme: FirmTheme): void {
  storage()?.setItem(STORAGE_KEY, JSON.stringify(theme))
  applyFirmTheme(theme)
}

export function applyFirmTheme(theme: FirmTheme = loadFirmTheme()): void {
  if (typeof document === 'undefined') return
  document.documentElement.style.setProperty('--navy', theme.accentColor)
  document.title = theme.name
}
