import { describe, expect, it } from 'vitest'
import { parseAppearance, resolveMode, windowTheme } from './appearance'

describe('resolveMode', () => {
  it('follows the system only when the choice is system', () => {
    expect(resolveMode('system', true)).toBe('dark')
    expect(resolveMode('system', false)).toBe('light')
  })

  it('ignores the system when the user chose a mode', () => {
    expect(resolveMode('light', true)).toBe('light')
    expect(resolveMode('dark', false)).toBe('dark')
  })
})

describe('parseAppearance', () => {
  it('keeps valid saved values', () => {
    expect(parseAppearance('light')).toBe('light')
    expect(parseAppearance('dark')).toBe('dark')
    expect(parseAppearance('system')).toBe('system')
  })

  it('falls back to system for missing or unknown values', () => {
    expect(parseAppearance(undefined)).toBe('system')
    expect(parseAppearance(null)).toBe('system')
    expect(parseAppearance('sepia')).toBe('system')
    expect(parseAppearance(true)).toBe('system')
  })
})

describe('windowTheme', () => {
  it('lets the window follow the system for the system choice', () => {
    expect(windowTheme('system')).toBeNull()
    expect(windowTheme('light')).toBe('light')
    expect(windowTheme('dark')).toBe('dark')
  })
})
