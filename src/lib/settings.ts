import type { Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  sounds: true,
  animations: true,
  dailyGoalXp: 100,
  defaultTestSize: 10,
  confirmBeforeLeave: true,
}

const ACTIVE_KEY = 'cn:activeProfile'
const settingsKey = (pid: string) => `cn:settings:${pid}`

function safeGet(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function safeSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* storage might be unavailable (private mode) – data still lives in IndexedDB */
  }
}

export const getActiveProfileId = () => safeGet(ACTIVE_KEY)
export const setActiveProfileId = (id: string | null) => safeSet(ACTIVE_KEY, id)

export function loadSettings(pid: string | null): Settings {
  if (!pid) return { ...DEFAULT_SETTINGS }
  const raw = safeGet(settingsKey(pid))
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(pid: string, s: Settings) {
  safeSet(settingsKey(pid), JSON.stringify(s))
  safeSet('cn:theme', s.theme)
}

export function removeSettings(pid: string) {
  safeSet(settingsKey(pid), null)
}

export function allSettings(): Record<string, Settings> {
  const out: Record<string, Settings> = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith('cn:settings:')) out[k.slice('cn:settings:'.length)] = loadSettings(k.slice('cn:settings:'.length))
    }
  } catch {
    /* ignore */
  }
  return out
}

export function applyTheme(theme: Settings['theme']) {
  const dark =
    theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', dark ? '#151411' : '#f7f2e7')
}

export function applyAnimations(on: boolean) {
  document.documentElement.classList.toggle('no-motion', !on)
}
