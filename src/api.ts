import { invoke } from '@tauri-apps/api/core'
import { load, type Store } from '@tauri-apps/plugin-store'
import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { parseAppearance, windowTheme } from './appearance'
import type { Appearance, Language, LayoutMode, PaydayInfo, Schedule } from './types'

export type { Update }

const SCHEDULE_KEY = 'schedule'
const LAYOUT_KEY = 'layout'
const LANGUAGE_KEY = 'language'
const THEME_KEY = 'seasonalTheme'
const APPEARANCE_KEY = 'appearance'
let storePromise: Promise<Store> | null = null

function getStore(): Promise<Store> {
  if (!storePromise) {
    storePromise = load('settings.json', { defaults: {}, autoSave: false }).catch((err) => {
      storePromise = null // allow a retry after a failure
      throw err
    })
  }
  return storePromise
}

function isSchedule(value: unknown): value is Schedule {
  if (typeof value !== 'object' || value === null) return false
  const { firstDay, secondDay } = value as Record<string, unknown>
  return (
    Number.isInteger(firstDay) &&
    Number.isInteger(secondDay) &&
    (firstDay as number) >= 1 &&
    (firstDay as number) <= 31 &&
    (secondDay as number) >= 1 &&
    (secondDay as number) <= 31 &&
    firstDay !== secondDay
  )
}

/** Returns the saved schedule, or null on first launch (or if the saved value is unusable). */
export async function loadSchedule(): Promise<Schedule | null> {
  const store = await getStore()
  const saved = await store.get<unknown>(SCHEDULE_KEY)
  return isSchedule(saved) ? saved : null
}

export async function saveSchedule(schedule: Schedule): Promise<void> {
  const store = await getStore()
  await store.set(SCHEDULE_KEY, schedule)
  await store.save()
}

/** All date math happens in Rust. */
export function getPaydayInfo(schedule: Schedule): Promise<PaydayInfo> {
  return invoke<PaydayInfo>('get_payday_info', { schedule })
}

/**
 * Asks Rust to download the latest holiday list from GitHub (cached on disk).
 * Resolves true when the list was confirmed, so the caller can reload the countdown.
 * Offline or failing is fine: the cached or built-in list keeps working.
 */
export async function refreshHolidays(): Promise<boolean> {
  const result = await invoke<{ synced: boolean }>('refresh_holidays')
  return result.synced
}

/** The saved layout. Anything missing or unknown means the full layout. */
export async function loadLayout(): Promise<LayoutMode> {
  const store = await getStore()
  const saved = await store.get<unknown>(LAYOUT_KEY)
  return saved === 'compact' ? 'compact' : 'full'
}

export async function saveLayout(mode: LayoutMode): Promise<void> {
  const store = await getStore()
  await store.set(LAYOUT_KEY, mode)
  await store.save()
}

/** Asks Rust to resize the window for this layout (sizes live in src-tauri/src/layout.rs). */
export function applyLayout(mode: LayoutMode): Promise<void> {
  return invoke<void>('set_layout_mode', { mode })
}

/** The saved language. Anything missing or unknown means Tagalog. */
export async function loadLanguage(): Promise<Language> {
  const store = await getStore()
  const saved = await store.get<unknown>(LANGUAGE_KEY)
  return saved === 'en' ? 'en' : 'tl'
}

export async function saveLanguage(language: Language): Promise<void> {
  const store = await getStore()
  await store.set(LANGUAGE_KEY, language)
  await store.save()
}

/** Opens the feedback form in the default browser. The address lives in Rust (commands.rs). */
export function openFeedbackForm(): Promise<void> {
  return invoke<void>('open_feedback_form')
}

/**
 * Asks the update server (latest.json on GitHub, see tauri.conf.json) whether a newer signed
 * version exists. Resolves null when up to date; rejects when offline or not configured yet.
 */
export function checkForUpdate(): Promise<Update | null> {
  return check()
}

/**
 * Downloads and installs the update, then restarts the app. `onProgress` gets 0-100, or null
 * when the download size is unknown. On Windows the installer closes the app itself, so the
 * promise may never resolve: that is normal.
 */
export async function installUpdate(update: Update, onProgress: (percent: number | null) => void): Promise<void> {
  let total = 0
  let received = 0
  onProgress(null)
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = event.data.contentLength ?? 0
    } else if (event.event === 'Progress') {
      received += event.data.chunkLength
      onProgress(total > 0 ? Math.min(100, Math.round((received / total) * 100)) : null)
    }
  })
  await relaunch()
}

/** Opens the GitHub releases page in the default browser (manual-download fallback). Address lives in Rust. */
export function openReleasePage(): Promise<void> {
  return invoke<void>('open_release_page')
}

/** Whether the app starts with Windows (the real state of the startup entry, not a saved copy). */
export function getAutostart(): Promise<boolean> {
  return isEnabled()
}

export async function setAutostart(on: boolean): Promise<void> {
  if (on) await enable()
  else await disable()
}

/** Sends the tray menu texts of the chosen language to Rust (they live in copy.ts). */
export function setTrayLabels(open: string, quit: string, tooltip: string): Promise<void> {
  return invoke<void>('set_tray_labels', { open, quit, tooltip })
}

/** Calls back when the window is brought back from the tray. Returns the unlisten function. */
export function onWindowShown(handler: () => void): Promise<() => void> {
  return listen('main-window-shown', handler)
}

/** Saved light/dark choice. System unless the user picked one. */
export async function loadAppearance(): Promise<Appearance> {
  const store = await getStore()
  return parseAppearance(await store.get<unknown>(APPEARANCE_KEY))
}

export async function saveAppearance(choice: Appearance): Promise<void> {
  const store = await getStore()
  await store.set(APPEARANCE_KEY, choice)
  await store.save()
}

/** Makes the native window (title bar) match the choice; "system" lets it follow Windows. */
export function applyWindowTheme(choice: Appearance): Promise<void> {
  return getCurrentWindow().setTheme(windowTheme(choice))
}

/** Whether the seasonal theme may show (it still only appears in its own dates). On unless turned off. */
export async function loadSeasonalTheme(): Promise<boolean> {
  const store = await getStore()
  const saved = await store.get<unknown>(THEME_KEY)
  return saved !== false
}

export async function saveSeasonalTheme(on: boolean): Promise<void> {
  const store = await getStore()
  await store.set(THEME_KEY, on)
  await store.save()
}
