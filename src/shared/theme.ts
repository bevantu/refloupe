export type ThemeMode = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'theme'

export function normalizeTheme(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

export function resolveTheme(mode: ThemeMode, systemDark: boolean): ResolvedTheme {
  return mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
}

export function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

export function readCachedTheme(): ThemeMode {
  try {
    if (typeof localStorage !== 'undefined') return normalizeTheme(localStorage.getItem(THEME_KEY))
  } catch {}
  return 'system'
}

function writeCachedTheme(mode: ThemeMode): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, mode)
  } catch {}
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const normalized = normalizeTheme(mode)
  const resolved = resolveTheme(normalized, systemPrefersDark())
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved
    document.documentElement.dataset.themeMode = normalized
    document.documentElement.style.colorScheme = resolved
  }
  return resolved
}

export async function loadTheme(): Promise<ThemeMode> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    try {
      const stored = await chrome.storage.local.get(THEME_KEY)
      if (THEME_KEY in stored) {
        const mode = normalizeTheme(stored[THEME_KEY])
        writeCachedTheme(mode)
        return mode
      }
    } catch {}
  }
  return readCachedTheme()
}

export async function saveTheme(mode: ThemeMode): Promise<void> {
  const normalized = normalizeTheme(mode)
  writeCachedTheme(normalized)
  applyTheme(normalized)
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [THEME_KEY]: normalized })
  }
}

export function subscribeTheme(onChange: (mode: ThemeMode, resolved: ResolvedTheme) => void): () => void {
  let live = true
  let current = readCachedTheme()
  applyTheme(current)

  void loadTheme().then((stored) => {
    if (!live) return
    current = stored
    const resolved = applyTheme(current)
    onChange(current, resolved)
  })

  const media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : undefined
  const onMediaChange = () => {
    if (!live || current !== 'system') return
    const resolved = applyTheme(current)
    onChange(current, resolved)
  }
  media?.addEventListener('change', onMediaChange)

  const onStorageChanged = (delta: Record<string, chrome.storage.StorageChange>) => {
    if (!live || !delta[THEME_KEY]) return
    current = normalizeTheme(delta[THEME_KEY].newValue)
    writeCachedTheme(current)
    const resolved = applyTheme(current)
    onChange(current, resolved)
  }
  const hasChromeStorage = typeof chrome !== 'undefined' && !!chrome.storage?.local?.onChanged
  if (hasChromeStorage) chrome.storage.local.onChanged.addListener(onStorageChanged)

  const onLocalStorage = (e: StorageEvent) => {
    if (!live || e.key !== THEME_KEY) return
    current = normalizeTheme(e.newValue)
    const resolved = applyTheme(current)
    onChange(current, resolved)
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onLocalStorage)

  return () => {
    live = false
    media?.removeEventListener('change', onMediaChange)
    if (hasChromeStorage) chrome.storage.local.onChanged.removeListener(onStorageChanged)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onLocalStorage)
  }
}
