import {read, write} from './storage'

export type Theme = 'auto' | 'light' | 'sepia' | 'dark'
export type ResolvedTheme = 'light' | 'sepia' | 'dark'
export const themeKey = 'theme'

export function parseTheme(value: unknown): Theme {
  return value === 'light' || value === 'sepia' || value === 'dark' ? value : 'auto'
}

export function storedTheme(): Theme {
  return parseTheme(read(themeKey))
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === 'auto') return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return theme
}

// Keep the browser chrome colour in step with the paper colour.
export function applyTheme(theme: Theme = storedTheme()): ResolvedTheme {
  const resolved = resolveTheme(theme)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.colorScheme = resolved === 'dark' ? 'dark' : 'light'
  const color = resolved === 'dark' ? '#0e1513' : resolved === 'sepia' ? '#f4ecdb' : '#f4f8f6'
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = color
  return resolved
}

export function saveTheme(theme: Theme): Theme | null {
  const next = parseTheme(theme)
  if (!write(themeKey, next)) return null
  applyTheme(next)
  return next
}
