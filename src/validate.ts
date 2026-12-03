// Reading saved settings safely. Used by both the desktop and the web build, so a saved value
// that is missing or unusable always falls back to the same default.

import type { Language, LayoutMode, Schedule } from './types'

export function isSchedule(value: unknown): value is Schedule {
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

/** Anything missing or unknown means the full layout. */
export function parseLayout(saved: unknown): LayoutMode {
  return saved === 'compact' ? 'compact' : 'full'
}

/** Anything missing or unknown means Tagalog. */
export function parseLanguage(saved: unknown): Language {
  return saved === 'en' ? 'en' : 'tl'
}

/** On unless explicitly turned off. */
export function parseSeasonalTheme(saved: unknown): boolean {
  return saved !== false
}
