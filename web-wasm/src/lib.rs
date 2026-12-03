//! Kelan Sahod for the browser. The date and payday logic is the SAME Rust code as the desktop
//! app: the pure modules are included straight from `src-tauri/src`, so there is no second copy
//! to keep in sync. Like the desktop app, this layer knows nothing about the clock or the disk:
//! the browser passes in today's date (Asia/Manila) and the downloaded holiday list.
//!
//! `compute_info` is plain Rust (tested natively with `cargo test`); `payday_info_json` and
//! `holidays_json_is_valid` are the thin WebAssembly entry points around it.

#![allow(dead_code)]

#[path = "../../src-tauri/src/holidays.rs"]
mod holidays;
#[path = "../../src-tauri/src/payday.rs"]
mod payday;
#[path = "../../src-tauri/src/season.rs"]
mod season;

use chrono::{Datelike, NaiveDate};
use holidays::{HolidayStatus, Holidays, ListSource, MovableFile};
use payday::{payday_info, Schedule};
use wasm_bindgen::prelude::*;

/// Parses and validates a downloaded holiday list. Anything unusable is simply not used.
fn usable_remote(json: &str) -> Option<MovableFile> {
    let file = holidays::parse_movable(json).ok()?;
    holidays::validate_remote(&file).ok()?;
    Some(file)
}

/// Same steps as the desktop app's `get_payday_info`, but with everything passed in.
/// `remote_json` is the last downloaded holiday list (if any); `verified_recently` says it was
/// confirmed against GitHub in the last day. Returns the `PaydayInfo` as JSON.
pub fn compute_info(
    schedule_json: &str,
    today: &str,
    remote_json: Option<&str>,
    verified_recently: bool,
) -> Result<String, String> {
    let schedule: Schedule =
        serde_json::from_str(schedule_json).map_err(|e| format!("invalid schedule: {e}"))?;
    schedule.validate()?;

    let today = NaiveDate::parse_from_str(today, "%Y-%m-%d")
        .map_err(|_| format!("today must look like 2026-12-03, got {today:?}"))?;
    let year = today.year();

    let embedded = holidays::parse_movable(holidays::EMBEDDED_MOVABLE_JSON)
        .map_err(|e| format!("embedded holidays.json is invalid: {e}"))?;
    let (list, source) = holidays::resolve(embedded, remote_json.and_then(usable_remote));

    // A payday can move across a year boundary, so load a few years around today.
    let calendar = Holidays::build((year - 2)..=(year + 2), &list.holidays);
    let status = HolidayStatus {
        missing_for_year: holidays::movable_missing_for_year(&list.holidays, year),
        verified_recently: source == ListSource::Remote && verified_recently,
        updated: list.updated,
        source,
    };

    let info = payday_info(today, &schedule, &calendar, &status);
    serde_json::to_string(&info).map_err(|e| e.to_string())
}

/// WebAssembly entry: the payday info as JSON (or a thrown error message).
#[wasm_bindgen]
pub fn payday_info_json(
    schedule_json: &str,
    today: &str,
    remote_json: Option<String>,
    verified_recently: bool,
) -> Result<String, String> {
    compute_info(schedule_json, today, remote_json.as_deref(), verified_recently)
}

/// WebAssembly entry: true when a downloaded holiday list is valid and safe to keep.
#[wasm_bindgen]
pub fn holidays_json_is_valid(json: &str) -> bool {
    usable_remote(json).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    const SCHEDULE: &str = r#"{"firstDay":15,"secondDay":30}"#;

    fn info(today: &str) -> Value {
        serde_json::from_str(&compute_info(SCHEDULE, today, None, false).unwrap()).unwrap()
    }

    #[test]
    fn payday_before_a_holiday_moves_earlier() {
        // Nov 30 2026 is Bonifacio Day (and the weekend before it), so payday is Fri Nov 27.
        let v = info("2026-11-20");
        assert_eq!(v["nextPayday"]["actualDate"], "2026-11-27");
        assert_eq!(v["nextPayday"]["nominalDate"], "2026-11-30");
        assert_eq!(v["daysLeft"], 7);
        assert_eq!(v["season"], Value::Null);
    }

    #[test]
    fn december_has_the_christmas_season_and_a_plain_payday() {
        let v = info("2026-12-03");
        assert_eq!(v["nextPayday"]["actualDate"], "2026-12-15");
        assert_eq!(v["daysLeft"], 12);
        assert_eq!(v["season"], "christmas");
    }

    #[test]
    fn payday_today_counts_zero_days() {
        let v = info("2026-12-15");
        assert_eq!(v["daysLeft"], 0);
    }

    #[test]
    fn bad_input_gives_a_clear_error_not_a_crash() {
        assert!(compute_info("not json", "2026-12-03", None, false).is_err());
        assert!(compute_info(r#"{"firstDay":15,"secondDay":15}"#, "2026-12-03", None, false).is_err());
        assert!(compute_info(r#"{"firstDay":0,"secondDay":30}"#, "2026-12-03", None, false).is_err());
        let err = compute_info(SCHEDULE, "03/12/2026", None, false).unwrap_err();
        assert!(err.contains("2026-12-03"), "{err}");
        assert!(compute_info(SCHEDULE, "2026-02-30", None, false).is_err());
    }

    #[test]
    fn a_broken_downloaded_list_falls_back_to_the_built_in_one() {
        let with_junk = compute_info(SCHEDULE, "2026-11-20", Some("{ nope"), true).unwrap();
        assert_eq!(with_junk, compute_info(SCHEDULE, "2026-11-20", None, false).unwrap());
        assert!(!holidays_json_is_valid("{ nope"));
        assert!(!holidays_json_is_valid(""));
    }

    #[test]
    fn the_built_in_list_is_a_valid_download() {
        // The file the app ships is also what GitHub serves, so it must pass the same check.
        assert!(holidays_json_is_valid(holidays::EMBEDDED_MOVABLE_JSON));
        let v: Value = serde_json::from_str(
            &compute_info(SCHEDULE, "2026-11-20", Some(holidays::EMBEDDED_MOVABLE_JSON), true).unwrap(),
        )
        .unwrap();
        assert!(v["holidayListUpdated"].is_string());
    }

    #[test]
    fn every_day_of_a_year_gives_a_payday_on_or_after_today() {
        // Sanity sweep: never panics, always picks a payday on or after today.
        let mut day = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        for _ in 0..365 {
            let v = info(&day.format("%Y-%m-%d").to_string());
            let next = v["nextPayday"]["actualDate"].as_str().unwrap();
            assert!(next >= day.format("%Y-%m-%d").to_string().as_str(), "{day}");
            day = day.succ_opt().unwrap();
        }
    }
}
