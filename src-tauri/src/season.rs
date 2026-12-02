//! Seasonal themes, pure part: which theme (if any) applies on a given day.
//!
//! Exactly ONE theme (or none) is chosen per day, using the computer's date in Asia/Manila
//! like the rest of the app. Vue never does this date math: it only reads the `Season`
//! that `payday_info` returns.
//!
//! Priority, highest first (so overlaps are settled here and nowhere else):
//!   1. Valentine's       Feb 13 to 14
//!   2. Chinese New Year  the eve and the day, read from the holiday list (`holidays.json`)
//!   3. Christmas         Dec 1 to 31
//!   4. New Year          Jan 1 to 6 (until Three Kings)
//! Every other day has no theme (the default green).

use crate::holidays::Holidays;
use chrono::{Datelike, Days, NaiveDate};
use serde::Serialize;

/// Which theme, greeting and message set to use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Season {
    /// December 1 to 31
    Christmas,
    /// January 1 to 6 (until Three Kings)
    NewYear,
    /// The eve of Chinese New Year and the day itself (the date moves every year)
    ChineseNewYear,
    /// February 13 to 14
    Valentines,
}

/// Last day of the Christmas / New Year theme in January (Three Kings, "Tatlong Hari").
pub const LAST_JANUARY_DAY: u32 = 6;

/// The holiday name that marks Chinese New Year in `holidays.json`. Must match that entry.
pub const CHINESE_NEW_YEAR_NAME: &str = "Chinese New Year";

fn is_valentines(today: NaiveDate) -> bool {
    today.month() == 2 && (today.day() == 13 || today.day() == 14)
}

/// Chinese New Year is the day itself, or the day before it. If the holiday list has no
/// "Chinese New Year" entry for the year, there is simply no theme.
fn is_chinese_new_year_window(today: NaiveDate, holidays: &Holidays) -> bool {
    if holidays.is_named(today, CHINESE_NEW_YEAR_NAME) {
        return true;
    }
    today
        .checked_add_days(Days::new(1))
        .is_some_and(|tomorrow| holidays.is_named(tomorrow, CHINESE_NEW_YEAR_NAME))
}

/// `None` when no theme applies today.
pub fn season_for(today: NaiveDate, holidays: &Holidays) -> Option<Season> {
    if is_valentines(today) {
        return Some(Season::Valentines);
    }
    if is_chinese_new_year_window(today, holidays) {
        return Some(Season::ChineseNewYear);
    }
    match (today.month(), today.day()) {
        (12, _) => Some(Season::Christmas),
        (1, day) if day <= LAST_JANUARY_DAY => Some(Season::NewYear),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::holidays::Holiday;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    /// Test holiday list with Chinese New Year on the given date (or none at all).
    fn cny(date: Option<NaiveDate>) -> Holidays {
        Holidays::from_entries(date.map(|date| Holiday {
            date,
            name: "Chinese New Year".to_string(),
        }))
    }

    fn none() -> Holidays {
        cny(None)
    }

    #[test]
    fn all_of_december_is_christmas() {
        for day in 1..=31 {
            assert_eq!(season_for(d(2026, 12, day), &none()), Some(Season::Christmas), "Dec {day}");
        }
    }

    #[test]
    fn january_1_to_6_is_new_year() {
        for day in 1..=6 {
            assert_eq!(season_for(d(2027, 1, day), &none()), Some(Season::NewYear), "Jan {day}");
        }
    }

    #[test]
    fn the_christmas_theme_ends_after_three_kings_and_starts_on_december_first() {
        assert_eq!(season_for(d(2027, 1, 7), &none()), None);
        assert_eq!(season_for(d(2026, 11, 30), &none()), None);
    }

    #[test]
    fn valentines_is_february_13_and_14_only() {
        let h = none();
        assert_eq!(season_for(d(2027, 2, 12), &h), None);
        assert_eq!(season_for(d(2027, 2, 13), &h), Some(Season::Valentines));
        assert_eq!(season_for(d(2027, 2, 14), &h), Some(Season::Valentines));
        assert_eq!(season_for(d(2027, 2, 15), &h), None);
    }

    #[test]
    fn chinese_new_year_2027_shows_on_the_eve_and_the_day() {
        let h = cny(Some(d(2027, 2, 6)));
        assert_eq!(season_for(d(2027, 2, 4), &h), None);
        assert_eq!(season_for(d(2027, 2, 5), &h), Some(Season::ChineseNewYear)); // eve
        assert_eq!(season_for(d(2027, 2, 6), &h), Some(Season::ChineseNewYear)); // the day
        assert_eq!(season_for(d(2027, 2, 7), &h), None);
    }

    #[test]
    fn chinese_new_year_follows_the_date_in_the_list_not_a_fixed_date() {
        // 2028: late January. Neither Feb 5-6 nor Dec/Jan Christmas rules are involved.
        let h = cny(Some(d(2028, 1, 26)));
        assert_eq!(season_for(d(2028, 1, 24), &h), None);
        assert_eq!(season_for(d(2028, 1, 25), &h), Some(Season::ChineseNewYear));
        assert_eq!(season_for(d(2028, 1, 26), &h), Some(Season::ChineseNewYear));
        assert_eq!(season_for(d(2028, 2, 5), &h), None);
        assert_eq!(season_for(d(2028, 2, 6), &h), None);
    }

    #[test]
    fn no_chinese_new_year_entry_means_no_theme() {
        assert_eq!(season_for(d(2027, 2, 5), &none()), None);
        assert_eq!(season_for(d(2027, 2, 6), &none()), None);
    }

    #[test]
    fn valentines_wins_when_chinese_new_year_lands_on_it() {
        // 2029: Chinese New Year is Feb 13, the same day as the Valentine's theme starts.
        let h = cny(Some(d(2029, 2, 13)));
        assert_eq!(season_for(d(2029, 2, 12), &h), Some(Season::ChineseNewYear)); // eve, no clash
        assert_eq!(season_for(d(2029, 2, 13), &h), Some(Season::Valentines)); // clash: Valentine's wins
        assert_eq!(season_for(d(2029, 2, 14), &h), Some(Season::Valentines));
        // And when it falls on the 14th, the 13th (its eve) is also Valentine's.
        let h = cny(Some(d(2030, 2, 14)));
        assert_eq!(season_for(d(2030, 2, 13), &h), Some(Season::Valentines));
        assert_eq!(season_for(d(2030, 2, 14), &h), Some(Season::Valentines));
    }

    #[test]
    fn the_holiday_name_match_ignores_case_and_edge_spaces() {
        let h = Holidays::from_entries([Holiday {
            date: d(2027, 2, 6),
            name: "  chinese new year ".to_string(),
        }]);
        assert_eq!(season_for(d(2027, 2, 6), &h), Some(Season::ChineseNewYear));
        // A different holiday on that date is not Chinese New Year.
        let other = Holidays::from_entries([Holiday {
            date: d(2027, 2, 6),
            name: "Some Other Holiday".to_string(),
        }]);
        assert_eq!(season_for(d(2027, 2, 6), &other), None);
    }

    #[test]
    fn every_other_day_has_no_season() {
        let h = cny(Some(d(2027, 2, 6)));
        for month in 3..=11 {
            assert_eq!(season_for(d(2027, month, 15), &h), None, "month {month}");
        }
        assert_eq!(season_for(d(2027, 1, 31), &h), None);
        assert_eq!(season_for(d(2027, 2, 20), &h), None);
    }

    #[test]
    fn serializes_in_camel_case_for_the_frontend() {
        let json = |s: Season| serde_json::to_string(&s).unwrap();
        assert_eq!(json(Season::Christmas), r#""christmas""#);
        assert_eq!(json(Season::NewYear), r#""newYear""#);
        assert_eq!(json(Season::ChineseNewYear), r#""chineseNewYear""#);
        assert_eq!(json(Season::Valentines), r#""valentines""#);
        assert_eq!(serde_json::to_string(&None::<Season>).unwrap(), "null");
    }
}
