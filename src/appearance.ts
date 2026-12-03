// Light / dark mode. "system" follows the operating system and changes with it.
// This is only a choice of colors (not date logic), so it lives in the frontend.

import type { Appearance } from './types'

export const APPEARANCES: readonly Appearance[] = ['system', 'light', 'dark']

/** Which look to draw: the user's choice, or the system's when the choice is "system". */
export function resolveMode(choice: Appearance, systemDark: boolean): 'light' | 'dark' {
  if (choice === 'light') return 'light'
  if (choice === 'dark') return 'dark'
  return systemDark ? 'dark' : 'light'
}

/** Reads a saved value; anything unknown (or missing) means "system". */
export function parseAppearance(saved: unknown): Appearance {
  return APPEARANCES.includes(saved as Appearance) ? (saved as Appearance) : 'system'
}

/** What to tell the native window (title bar): null = follow the system. */
export function windowTheme(choice: Appearance): 'light' | 'dark' | null {
  return choice === 'system' ? null : choice
}
