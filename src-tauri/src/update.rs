//! Update check, pure part: compares the running version with GitHub's "latest release".
//!
//! No network and no Tauri in here. `remote.rs` downloads the release JSON and hands it
//! to `evaluate`, which decides whether a newer version exists.

use serde::{Deserialize, Serialize};

/// A plain `major.minor.patch` version. The derived ordering compares field by field,
/// so 0.1.10 is newer than 0.1.9 (it is NOT compared as text).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version {
    pub major: u32,
    pub minor: u32,
    pub patch: u32,
}

impl std::fmt::Display for Version {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}

fn number(part: &str) -> Option<u32> {
    if part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    part.parse().ok()
}

/// Reads "0.1.4" or "v0.1.4". Anything else (two parts, four parts, "-beta", letters,
/// empty text) is not a version and gives `None`.
pub fn parse_version(text: &str) -> Option<Version> {
    let text = text.trim();
    let text = text
        .strip_prefix('v')
        .or_else(|| text.strip_prefix('V'))
        .unwrap_or(text);

    let mut parts = text.split('.');
    let major = number(parts.next()?)?;
    let minor = number(parts.next()?)?;
    let patch = number(parts.next()?)?;
    if parts.next().is_some() {
        return None;
    }
    Some(Version { major, minor, patch })
}

/// What the frontend receives (serde camelCase).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    /// True only when the latest published release is newer than the running app.
    pub available: bool,
    /// The latest published version ("0.1.4", no "v"), when there is one.
    pub latest_version: Option<String>,
}

/// The only parts of GitHub's release JSON we read.
#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
}

/// Decides from GitHub's "latest release" JSON whether `current` can be updated.
///
/// - Drafts and pre-releases are ignored (reported as "nothing new").
/// - An unreadable response or an unrecognizable tag is an error, so the UI says
///   "couldn't check" instead of wrongly claiming "up to date".
/// - A release that is older than, or equal to, the running version is "up to date".
pub fn evaluate(current: &str, release_json: &str) -> Result<UpdateCheck, String> {
    let current = parse_version(current).ok_or_else(|| format!("unreadable app version: {current}"))?;
    let release: Release =
        serde_json::from_str(release_json).map_err(|e| format!("unreadable release data: {e}"))?;

    if release.draft || release.prerelease {
        return Ok(UpdateCheck {
            available: false,
            latest_version: None,
        });
    }

    let latest = parse_version(&release.tag_name)
        .ok_or_else(|| format!("unrecognized release tag: {}", release.tag_name))?;

    Ok(UpdateCheck {
        available: latest > current,
        latest_version: Some(latest.to_string()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(major: u32, minor: u32, patch: u32) -> Version {
        Version { major, minor, patch }
    }

    #[test]
    fn parses_plain_and_v_prefixed_versions() {
        assert_eq!(parse_version("0.1.4"), Some(v(0, 1, 4)));
        assert_eq!(parse_version("v0.1.4"), Some(v(0, 1, 4)));
        assert_eq!(parse_version("V1.20.300"), Some(v(1, 20, 300)));
        assert_eq!(parse_version("  v0.1.4\n"), Some(v(0, 1, 4)));
    }

    #[test]
    fn rejects_anything_that_is_not_major_minor_patch() {
        for bad in [
            "", "v", "0.1", "0.1.4.2", "v0.1.x", "0.1.4-beta", "0.1.4+build", "latest", "1..2", "-1.0.0",
            "v v0.1.4", "99999999999.0.0",
        ] {
            assert_eq!(parse_version(bad), None, "should reject: {bad:?}");
        }
    }

    #[test]
    fn compares_numbers_not_text() {
        assert!(v(0, 1, 10) > v(0, 1, 9));
        assert!(v(0, 2, 0) > v(0, 1, 99));
        assert!(v(1, 0, 0) > v(0, 99, 99));
        assert_eq!(v(0, 1, 3), v(0, 1, 3));
    }

    #[test]
    fn displays_without_a_v() {
        assert_eq!(v(0, 1, 4).to_string(), "0.1.4");
    }

    #[test]
    fn a_newer_release_is_available() {
        let result = evaluate("0.1.3", r#"{ "tag_name": "v0.1.4", "draft": false, "prerelease": false }"#).unwrap();
        assert_eq!(
            result,
            UpdateCheck {
                available: true,
                latest_version: Some("0.1.4".into())
            }
        );
    }

    #[test]
    fn the_same_or_an_older_release_is_up_to_date() {
        for tag in ["v0.1.3", "v0.1.2", "v0.0.9"] {
            let json = format!(r#"{{ "tag_name": "{tag}" }}"#);
            let result = evaluate("0.1.3", &json).unwrap();
            assert!(!result.available, "{tag} should not be an update");
            assert!(result.latest_version.is_some());
        }
    }

    #[test]
    fn ten_is_newer_than_nine() {
        assert!(evaluate("0.1.9", r#"{ "tag_name": "v0.1.10" }"#).unwrap().available);
        assert!(!evaluate("0.1.10", r#"{ "tag_name": "v0.1.9" }"#).unwrap().available);
    }

    #[test]
    fn drafts_and_prereleases_are_ignored() {
        for json in [
            r#"{ "tag_name": "v9.9.9", "draft": true }"#,
            r#"{ "tag_name": "v9.9.9", "prerelease": true }"#,
        ] {
            let result = evaluate("0.1.3", json).unwrap();
            assert!(!result.available);
            assert_eq!(result.latest_version, None);
        }
    }

    #[test]
    fn bad_data_is_an_error_not_a_false_up_to_date() {
        assert!(evaluate("0.1.3", "not json").is_err());
        assert!(evaluate("0.1.3", r#"{ "name": "no tag here" }"#).is_err());
        assert!(evaluate("0.1.3", r#"{ "tag_name": "release-final" }"#).is_err());
        assert!(evaluate("0.1.3", r#"{ "tag_name": "v0.1.4-beta" }"#).is_err());
        assert!(evaluate("garbage", r#"{ "tag_name": "v0.1.4" }"#).is_err());
    }

    #[test]
    fn extra_fields_in_the_github_response_are_ignored() {
        let json = r#"{ "id": 1, "tag_name": "v0.2.0", "name": "Big one", "assets": [ { "name": "x.exe" } ],
                        "draft": false, "prerelease": false, "body": "notes" }"#;
        assert!(evaluate("0.1.3", json).unwrap().available);
    }

    #[test]
    fn serializes_in_camel_case_for_the_frontend() {
        let json = serde_json::to_string(&UpdateCheck {
            available: true,
            latest_version: Some("0.1.4".into()),
        })
        .unwrap();
        assert_eq!(json, r#"{"available":true,"latestVersion":"0.1.4"}"#);
    }
}
