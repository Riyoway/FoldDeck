use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Default, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CloseBehavior {
    #[default]
    Tray,
    Quit,
}

#[tauri::command]
pub fn get_close_behavior(app: tauri::AppHandle) -> Option<CloseBehavior> {
    #[cfg(windows)]
    return windows::get_close_behavior(&app);
    #[cfg(not(windows))]
    {
        let _ = app;
        None
    }
}

#[tauri::command]
pub fn set_close_behavior(app: tauri::AppHandle, behavior: CloseBehavior) -> Result<(), String> {
    #[cfg(windows)]
    return windows::set_close_behavior(&app, behavior);
    #[cfg(not(windows))]
    {
        let _ = (app, behavior);
        Err("System tray is unavailable.".into())
    }
}

#[tauri::command]
pub fn set_tray_labels(app: tauri::AppHandle, open: String, quit: String) -> Result<(), String> {
    #[cfg(windows)]
    return windows::set_tray_labels(&app, &open, &quit);
    #[cfg(not(windows))]
    {
        let _ = (app, open, quit);
        Ok(())
    }
}

#[cfg(windows)]
pub use windows::{on_window_event, setup, show_main_window};

#[cfg(windows)]
mod windows {
    use super::CloseBehavior;
    use std::path::{Path, PathBuf};
    use tauri::{
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
        App, AppHandle, Manager, Window, WindowEvent, Wry,
    };

    struct Tray {
        preference: PathBuf,
        open: MenuItem<Wry>,
        quit: MenuItem<Wry>,
    }

    pub fn get_close_behavior(app: &AppHandle) -> Option<CloseBehavior> {
        app.try_state::<Tray>().map(|tray| {
            std::fs::read(&tray.preference)
                .ok()
                .and_then(|raw| serde_json::from_slice(&raw).ok())
                .unwrap_or_default()
        })
    }

    pub fn set_close_behavior(app: &AppHandle, behavior: CloseBehavior) -> Result<(), String> {
        let tray = app
            .try_state::<Tray>()
            .ok_or("System tray is unavailable.")?;
        let json = serde_json::to_vec(&behavior).map_err(|error| error.to_string())?;
        crate::write_file_atomically(&tray.preference, json).map_err(|error| error.to_string())
    }

    pub fn set_tray_labels(app: &AppHandle, open: &str, quit: &str) -> Result<(), String> {
        if let Some(tray) = app.try_state::<Tray>() {
            tray.open
                .set_text(open)
                .map_err(|error| error.to_string())?;
            tray.quit
                .set_text(quit)
                .map_err(|error| error.to_string())?;
        }
        Ok(())
    }

    pub fn show_main_window(app: &AppHandle) {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }

    pub fn on_window_event(window: &Window, event: &WindowEvent) {
        if let WindowEvent::CloseRequested { api, .. } = event {
            if window.label() == "main"
                && matches!(
                    get_close_behavior(window.app_handle()),
                    Some(CloseBehavior::Tray)
                )
                && window.hide().is_ok()
            {
                api.prevent_close();
            }
        }
    }

    pub fn setup(app: &App, data_dir: &Path) -> tauri::Result<()> {
        let open = MenuItem::with_id(app, "tray-open", "Open FoldDeck", true, None::<&str>)?;
        let quit = MenuItem::with_id(app, "tray-quit", "Quit FoldDeck", true, None::<&str>)?;
        let menu = Menu::with_items(app, &[&open, &quit])?;
        let icon = app
            .default_window_icon()
            .ok_or_else(|| tauri::Error::AssetNotFound("FoldDeck icon".into()))?;
        TrayIconBuilder::with_id("folddeck")
            .icon(icon.clone())
            .tooltip("FoldDeck")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| match event.id().as_ref() {
                "tray-open" => show_main_window(app),
                "tray-quit" => app.exit(0),
                _ => (),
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
            })
            .build(app)?;
        app.manage(Tray {
            preference: data_dir.join("close-behavior.json"),
            open,
            quit,
        });
        Ok(())
    }
}
