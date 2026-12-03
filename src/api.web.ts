// The browser version of api.ts (same exported names, see api.parity.test.ts). It is swapped in
// for ./api when building with `--mode web` (see vite.config.ts), so no screen or component
// knows which build it is in.
//
// The payday and date logic is still the Rust code, compiled to WebAssembly (web-wasm/).
// Here we only: pass in today's date (Asia/Manila), keep settings in localStorage, and download
// the holiday list with fetch. Desktop-only things (tray, startup, window size, in-app
// updates) do nothing, and `features` tells the screens to hide their settings.

import init, { holidays_json_is_valid, payday_info_json } from './wasm/kelan_sahod_web.js'
import { parseAppearance } from './appearance'
import { isSchedule, parseLanguage, parseLayout, parseSeasonalTheme } from './validate'
import type { Appearance, Features, Language, LayoutMode, PaydayInfo, Schedule } from './types'

/** The web build never has an update to install (every deploy updates the page itself). */
export type Update = { version: string }

export const features: Features = { layout: false, startup: false, updates: false }

// Keep these two addresses the same as the ones in src-tauri/src (api.parity.test.ts checks).
const HOLIDAYS_URL = 'https://raw.githubusercontent.com/arabernardo/kelan-sahod/main/src-tauri/data/holidays.json'
const FEEDBACK_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSc-5TsLVlsRdxvEEJ9pXt7R2MU6n6JQtPVvpBa4hLJtuX84UA/viewform'

/** A downloaded list counts as "verified" for a day, like on the desktop. */
const VERIFIED_MS = 24 * 60 * 60 * 1000

// ---------- settings (localStorage; each browser keeps its own) ----------

const PREFIX = 'kelan-sahod:'

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Private mode or storage full: the app keeps working, it just will not remember.
  }
}

export async function loadSchedule(): Promise<Schedule | null> {
  const saved = read('schedule')
  return isSchedule(saved) ? saved : null
}

export async function saveSchedule(schedule: Schedule): Promise<void> {
  write('schedule', schedule)
}

export async function loadLayout(): Promise<LayoutMode> {
  return parseLayout(read('layout'))
}

export async function saveLayout(mode: LayoutMode): Promise<void> {
  write('layout', mode)
}

export async function loadLanguage(): Promise<Language> {
  return parseLanguage(read('language'))
}

export async function saveLanguage(language: Language): Promise<void> {
  write('language', language)
}

export async function loadAppearance(): Promise<Appearance> {
  return parseAppearance(read('appearance'))
}

export async function saveAppearance(choice: Appearance): Promise<void> {
  write('appearance', choice)
}

export async function loadSeasonalTheme(): Promise<boolean> {
  return parseSeasonalTheme(read('seasonalTheme'))
}

export async function saveSeasonalTheme(on: boolean): Promise<void> {
  write('seasonalTheme', on)
}

// ---------- payday logic (Rust, as WebAssembly) ----------

let wasmReady: Promise<unknown> | null = null

function ensureWasm(): Promise<unknown> {
  if (!wasmReady) {
    wasmReady = init().catch((err) => {
      wasmReady = null // allow a retry after a failure
      throw err
    })
  }
  return wasmReady
}

/**
 * Today's date in the Philippines as YYYY-MM-DD (the payday rules are Philippine). Add
 * `?today=2026-12-15` to the address to pretend it is another day, e.g. to see the payday screen.
 */
function todayInManila(): string {
  const pretend = new URLSearchParams(window.location.search).get('today')
  if (pretend && /^\d{4}-\d{2}-\d{2}$/.test(pretend)) return pretend
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

type CachedList = { text: string; fetchedAt: number }

function readCachedList(): CachedList | null {
  const saved = read('holidays') as Partial<CachedList> | undefined
  return saved && typeof saved.text === 'string' && typeof saved.fetchedAt === 'number'
    ? { text: saved.text, fetchedAt: saved.fetchedAt }
    : null
}

/** All date math happens in Rust (WebAssembly). */
export async function getPaydayInfo(schedule: Schedule): Promise<PaydayInfo> {
  await ensureWasm()
  const cached = readCachedList()
  const verified = cached !== null && Date.now() - cached.fetchedAt < VERIFIED_MS
  const json = payday_info_json(JSON.stringify(schedule), todayInManila(), cached?.text, verified)
  return JSON.parse(json) as PaydayInfo
}

/**
 * Downloads the latest holiday list from GitHub and keeps it for next time. Resolves true when
 * it was confirmed, so the caller reloads the countdown. Offline or failing is fine: the last
 * downloaded or built-in list keeps working.
 */
export async function refreshHolidays(): Promise<boolean> {
  const response = await fetch(HOLIDAYS_URL, { cache: 'no-store' })
  if (!response.ok) throw new Error(`holiday list: HTTP ${response.status}`)
  const text = await response.text()
  await ensureWasm()
  if (!holidays_json_is_valid(text)) throw new Error('the downloaded holiday list is not valid')
  write('holidays', { text, fetchedAt: Date.now() } satisfies CachedList)
  return true
}

// ---------- things a browser page does differently ----------

/** Opens the feedback form in a new tab. */
export async function openFeedbackForm(): Promise<void> {
  window.open(FEEDBACK_URL, '_blank', 'noopener,noreferrer')
}

// The page has no window to size, no tray, no startup entry, no title bar and no installer.
export async function applyLayout(_mode: LayoutMode): Promise<void> {}
export async function getAutostart(): Promise<boolean> {
  return false
}
export async function setAutostart(_on: boolean): Promise<void> {}
export async function setTrayLabels(_open: string, _quit: string, _tooltip: string): Promise<void> {}
export async function applyWindowTheme(_choice: Appearance): Promise<void> {}
export async function checkForUpdate(): Promise<Update | null> {
  return null
}
export async function installUpdate(_update: Update, _onProgress: (percent: number | null) => void): Promise<void> {}
export async function openReleasePage(): Promise<void> {}

/** App.vue already refreshes when the tab becomes visible again, so nothing extra to listen for. */
export async function onWindowShown(_handler: () => void): Promise<() => void> {
  return () => {}
}
