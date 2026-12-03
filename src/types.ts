// Mirrors the Rust response types in src-tauri/src/payday.rs (serde camelCase).
// Dates are ISO strings: YYYY-MM-DD.

export type Schedule = {
  firstDay: number
  secondDay: number
}

/** App language: Tagalog (conyo) or English */
export type Language = 'tl' | 'en'

/**
 * What the update UI shows. `installing` = downloading/installing a found update;
 * `installFailed` = it could not be installed (the UI offers a manual download instead).
 */
export type UpdateStatus = 'idle' | 'checking' | 'upToDate' | 'available' | 'installing' | 'installFailed' | 'failed'

/** Seasonal theme decided by Rust (the rules and their priority are in src-tauri/src/season.rs) */
export type Season = 'christmas' | 'newYear' | 'chineseNewYear' | 'valentines'

/** Light/dark choice: follow the system, or always light, or always dark */
export type Appearance = 'system' | 'light' | 'dark'

/** What a build of the app can do (the web build has no window, tray or updater) */
export type Features = {
  /** Compact / Full window sizes */
  layout: boolean
  /** Launch on startup + system tray */
  startup: boolean
  /** In-app updates */
  updates: boolean
}

/** Window layout: a small countdown-only window, or the full two-column landscape window */
export type LayoutMode = 'compact' | 'full'

export type AdjustReason =
  | { kind: 'saturday'; date: string }
  | { kind: 'sunday'; date: string }
  | { kind: 'holiday'; date: string; name: string }

export type AdjustedPayday = {
  actualDate: string
  nominalDate: string
  wasAdjusted: boolean
  /** 1 = Monday ... 7 = Sunday */
  actualWeekday: number
  /** Skipped days, from the nominal date going backwards */
  reasons: AdjustReason[]
}

export type HolidayState = 'past' | 'today' | 'upcoming'

export type MonthHoliday = {
  date: string
  name: string
  /** 1 = Monday ... 7 = Sunday */
  weekday: number
  state: HolidayState
}

export type PaydayInfo = {
  today: string
  daysLeft: number
  nextPayday: AdjustedPayday
  previousPayday: AdjustedPayday
  /** 0 = just got paid, 1 = payday is today */
  progress: number
  /** The movable holiday list has no entry at all for the current year */
  holidayDataMissingForYear: boolean
  /** Payday is within ~10 days and the list was not confirmed against GitHub in the last 24h */
  holidayListMayBeOutdated: boolean
  /** Date the holiday list in use was last edited (YYYY-MM-DD) */
  holidayListUpdated: string | null
  holidayListSource: 'embedded' | 'remote'
  /** Every holiday in the current month, in date order */
  monthHolidays: MonthHoliday[]
  /** The seasonal theme for today, or null (default look). Settings can still switch it off. */
  season: Season | null
}
