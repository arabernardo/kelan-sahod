//! Running in the background, pure part (no Tauri): the "start hidden" flag used when the app is
//! launched at Windows startup, and cleaning of the tray texts the frontend sends.

/// The command-line flag the startup entry passes (see `tauri_plugin_autostart::init` in lib.rs).
/// When present, the app starts hidden in the system tray instead of opening its window.
pub const HIDDEN_ARG: &str = "--minimized";

/// True when the app was launched with the start-hidden flag.
pub fn starts_hidden<I, S>(args: I) -> bool
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().any(|arg| arg.as_ref() == HIDDEN_ARG)
}

/// Longest tray text we accept (menu items and the tooltip are short by nature).
pub const MAX_LABEL_CHARS: usize = 60;

/// Trims a text from the frontend and caps its length. Empty text gives `fallback`.
pub fn clean_label(text: &str, fallback: &str) -> String {
    let trimmed: String = text.trim().chars().take(MAX_LABEL_CHARS).collect();
    let trimmed = trimmed.trim_end().to_string();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_the_start_hidden_flag() {
        assert!(starts_hidden(["kelan-sahod.exe", "--minimized"]));
        assert!(starts_hidden(vec!["--minimized".to_string()]));
        assert!(!starts_hidden(["kelan-sahod.exe"]));
        assert!(!starts_hidden(Vec::<String>::new()));
    }

    #[test]
    fn only_the_exact_flag_counts() {
        assert!(!starts_hidden(["--minimized=false"]));
        assert!(!starts_hidden(["minimized"]));
        assert!(!starts_hidden(["--MINIMIZED"]));
        assert!(!starts_hidden(["--date=2026-12-02"]));
    }

    #[test]
    fn labels_are_trimmed_and_capped() {
        assert_eq!(clean_label("  Open Kelan Sahod \n", "Open"), "Open Kelan Sahod");
        let long = "x".repeat(200);
        assert_eq!(clean_label(&long, "Open").chars().count(), MAX_LABEL_CHARS);
    }

    #[test]
    fn empty_labels_use_the_fallback() {
        assert_eq!(clean_label("", "Open"), "Open");
        assert_eq!(clean_label("   \t", "Quit"), "Quit");
    }

    #[test]
    fn labels_cut_inside_multibyte_text_stay_valid() {
        // Counts characters, not bytes: Tagalog accents and emoji must not be split.
        let text = "é".repeat(100);
        let cleaned = clean_label(&text, "Open");
        assert_eq!(cleaned.chars().count(), MAX_LABEL_CHARS);
        assert!(cleaned.chars().all(|c| c == 'é'));
    }
}
