import { describe, expect, it } from 'vitest'
import { isSchedule, parseLanguage, parseLayout, parseSeasonalTheme } from './validate'

describe('isSchedule', () => {
  it('accepts two different days from 1 to 31', () => {
    expect(isSchedule({ firstDay: 15, secondDay: 30 })).toBe(true)
    expect(isSchedule({ firstDay: 5, secondDay: 20 })).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isSchedule(null)).toBe(false)
    expect(isSchedule('15,30')).toBe(false)
    expect(isSchedule({ firstDay: 15, secondDay: 15 })).toBe(false)
    expect(isSchedule({ firstDay: 0, secondDay: 30 })).toBe(false)
    expect(isSchedule({ firstDay: 15, secondDay: 32 })).toBe(false)
    expect(isSchedule({ firstDay: 15.5, secondDay: 30 })).toBe(false)
    expect(isSchedule({ firstDay: '15', secondDay: 30 })).toBe(false)
  })
})

describe('defaults for saved values', () => {
  it('layout defaults to full', () => {
    expect(parseLayout('compact')).toBe('compact')
    expect(parseLayout('full')).toBe('full')
    expect(parseLayout(undefined)).toBe('full')
    expect(parseLayout('tiny')).toBe('full')
  })

  it('language defaults to Tagalog', () => {
    expect(parseLanguage('en')).toBe('en')
    expect(parseLanguage('tl')).toBe('tl')
    expect(parseLanguage(undefined)).toBe('tl')
    expect(parseLanguage('fr')).toBe('tl')
  })

  it('the seasonal theme is on unless turned off', () => {
    expect(parseSeasonalTheme(false)).toBe(false)
    expect(parseSeasonalTheme(true)).toBe(true)
    expect(parseSeasonalTheme(undefined)).toBe(true)
    expect(parseSeasonalTheme('no')).toBe(true)
  })
})
