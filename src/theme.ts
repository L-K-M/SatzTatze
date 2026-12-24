import {read, write} from './storage'

export type Theme = 'auto' | 'light' | 'sepia' | 'dark'

declare global {
  interface Window { applyTheme(): void }
}

export function storedTheme(): Theme {
  const value = read('theme')
  return value === 'light' || value === 'sepia' || value === 'dark' ? value : 'auto'
}

// public/theme-init.js applies the stored choice.
export function saveTheme(theme: Theme) {
  if (!write('theme', theme)) return false
  window.applyTheme()
  return true
}
