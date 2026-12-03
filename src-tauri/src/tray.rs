//! System tray: the icon next to the clock, with Open and Quit. Closing the main window only
//! hides it (see lib.rs), so the app keeps running here until the user chooses Quit.
//!
//! The tray menu texts come from `copy.ts` (the frontend sends them with `set_tray_labels`
//! whenever the language changes), so every user-facing string still lives in one place.

use crate::background::clean_label;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

const TRAY_ID: &str = "main";
const OPEN_ID: &str = "open";
const QUIT_ID: &str = "quit";

/// Shown until the frontend sends the real texts (a moment after launch).
const DEFAULT_OPEN: &str = "Open Kelan Sahod";
const DEFAULT_QUIT: &str = "Quit";
const DEFAULT_TOOLTIP: &str = "Kelan Sahod";

/// Name of the event the frontend listens to, to refresh the countdown when the window comes back.
pub const WINDOW_SHOWN_EVENT: &str = "main-window-shown";

/// The two menu items, kept so their texts can be changed when the language changes.
struct TrayItems {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

/// Brings the main window back: unhides, unminimizes, focuses, and tells the frontend to
/// refresh (the app may have been hidden for days).
pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    let _ = app.emit(WINDOW_SHOWN_EVENT, ());
}

/// Creates the tray icon and its menu. Left click opens the window; right click shows the menu.
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, OPEN_ID, DEFAULT_OPEN, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT_ID, DEFAULT_QUIT, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(DEFAULT_TOOLTIP)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            OPEN_ID => show_main_window(app),
            QUIT_ID => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    // Without a window icon there is nothing to show; skip the tray rather than crash.
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;

    app.manage(TrayItems { open, quit });
    Ok(())
}

/// Changes the tray texts (called by the frontend with the texts of the chosen language).
pub fn set_labels(app: &AppHandle, open: &str, quit: &str, tooltip: &str) -> tauri::Result<()> {
    if let Some(items) = app.try_state::<TrayItems>() {
        items.open.set_text(clean_label(open, DEFAULT_OPEN))?;
        items.quit.set_text(clean_label(quit, DEFAULT_QUIT))?;
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_tooltip(Some(clean_label(tooltip, DEFAULT_TOOLTIP)))?;
    }
    Ok(())
}
