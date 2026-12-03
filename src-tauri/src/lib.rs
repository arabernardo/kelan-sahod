// Pure modules (no Tauri, no UI): all payday, date and layout logic lives here.
mod holidays;
mod layout;
mod payday;

// Pure: which seasonal theme (if any) applies on a date.
mod season;

// The only module of ours that touches the network (optional holiday sync). In-app updates
// are handled by the official Tauri updater plugin (see tauri.conf.json > plugins > updater).
mod remote;

// Pure: the start-hidden flag and tray text cleaning.
mod background;

// System tray (icon, menu, bringing the window back).
mod tray;

// Thin Tauri command layer.
mod commands;

use tauri::Manager;

pub fn run() {
    let mut builder = tauri::Builder::default();

    // Must be the FIRST plugin. Starting the app a second time (shortcut, startup entry) does not
    // open another copy: it brings the running one back, which matters now that closing the
    // window leaves the app running in the system tray.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app);
        }));
    }

    builder
        .plugin(tauri_plugin_store::Builder::new().build())
        // Opens links in the default browser (feedback form and release page, both fixed in Rust).
        .plugin(tauri_plugin_opener::init())
        // Restarts the app after an update is installed.
        .plugin(tauri_plugin_process::init())
        // Closing the main window only hides it: the app keeps running in the system tray
        // until "Quit" is chosen from the tray menu.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_payday_info,
            commands::refresh_holidays,
            commands::set_layout_mode,
            commands::set_tray_labels,
            commands::open_feedback_form,
            commands::open_release_page
        ])
        .setup(|app| {
            // In-app updates (signed; checked against the public key in tauri.conf.json).
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;

            // "Launch when my computer starts" (Settings). The startup entry passes the
            // start-hidden flag, so the app begins in the tray instead of opening its window.
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                Some(vec![background::HIDDEN_ARG]),
            ))?;

            tray::setup(app.handle())?;

            // The window starts hidden (see tauri.conf.json). Size it for the saved layout
            // first, then show it, so a compact window never flashes at full size.
            // Any problem reading the settings simply means the Full layout.
            let mode = app
                .path()
                .app_data_dir()
                .ok()
                .and_then(|dir| std::fs::read_to_string(dir.join("settings.json")).ok())
                .map(|text| layout::layout_from_settings_json(&text))
                .unwrap_or_default();

            if let Some(window) = app.get_webview_window("main") {
                let _ = commands::apply_layout(&window, mode);
                // Started by the Windows startup entry: stay hidden in the tray.
                if !background::starts_hidden(std::env::args()) {
                    let _ = window.show();
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Kelan Sahod");
}
