mod files;
mod storage;
mod update;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// When true, closing the window hides StudentOS to the system tray so reminders keep working.
static CLOSE_TO_TRAY: AtomicBool = AtomicBool::new(true);

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Opens or closes the small always-on-top tools window (calculator, timer, quick add).
fn toggle_mini_window(app: &AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("mini") {
        return w.close().map_err(|e| e.to_string());
    }
    WebviewWindowBuilder::new(app, "mini", WebviewUrl::App("index.html".into()))
        .title("StudentOS Tools")
        .inner_size(340.0, 520.0)
        .min_inner_size(300.0, 380.0)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(false)
        .resizable(true)
        // Must match the main window's WebView2 settings (tauri.conf.json).
        .additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required")
        .disable_drag_drop_handler()
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_close_to_tray(enabled: bool) {
    CLOSE_TO_TRAY.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn toggle_mini(app: AppHandle) -> Result<(), String> {
    toggle_mini_window(&app)
}

#[tauri::command]
fn show_main_window(app: AppHandle) {
    show_main(&app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
            .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--minimized"])))
            .plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(|app, shortcut, event| {
                        if event.state != ShortcutState::Pressed {
                            return;
                        }
                        if shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space) {
                            show_main(app);
                            let _ = app.emit_to("main", "quick-add", ());
                        } else if shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::KeyK) {
                            let _ = toggle_mini_window(app);
                        }
                    })
                    .build(),
            );
    }

    builder
        .plugin(tauri_plugin_window_state::Builder::default().with_denylist(&["mini"]).build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open StudentOS", true, None::<&str>)?;
            let tools = MenuItem::with_id(app, "tools", "Calculator & tools (Ctrl+Shift+K)", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit StudentOS", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &tools, &quit])?;
            let mut tray = TrayIconBuilder::with_id("main").tooltip("StudentOS").menu(&menu).on_menu_event(|app, event| match event.id.as_ref() {
                "open" => show_main(app),
                "tools" => {
                    let _ = toggle_mini_window(app);
                }
                "quit" => app.exit(0),
                _ => {}
            });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Global hotkeys (ignored if another app already uses them).
            let gs = app.global_shortcut();
            let _ = gs.register(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space));
            let _ = gs.register(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyK));

            // Launched at Windows sign-in: start quietly in the tray.
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && CLOSE_TO_TRAY.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            storage::load_workspace,
            storage::save_workspace,
            storage::workspace_location,
            set_close_to_tray,
            quit_app,
            toggle_mini,
            show_main_window,
            files::default_backup_dir,
            files::backup_now,
            files::list_backups,
            files::read_backup,
            files::attach_file,
            files::attachment_path,
            files::open_attachment,
            files::remove_attachment,
            files::open_folder,
            update::check_update,
            update::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running StudentOS");
}
