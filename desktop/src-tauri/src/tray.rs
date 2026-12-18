//! THE TRAY ICON (round 131 — "is there a way for desktop app to minimize to system tray? and on linux
//! also I wish we could have an icon there").
//!
//! An icon in the system tray (Windows' notification area, the macOS menu bar, the Linux tray via
//! AppIndicator / StatusNotifier). Clicking it shows the window; its menu: Show Vexyline · Keep running
//! when closed (a tick, remembered) · Quit. With the tick on, closing the window hides it to the tray.
//!
//! Linux: the tray needs libayatana-appindicator3 (or libappindicator3) at run time. Without it —
//! some minimal desktops — there is no tray and closing the window closes it, as before.
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

/// Whether there is a tray icon, and whether closing the window hides it there.
#[derive(Default)]
pub struct Tray {
    pub shown: AtomicBool,
    pub keep: AtomicBool,
    /// The menu's items, to put them in the app's language (tray_texts).
    items: Mutex<Option<(MenuItem<tauri::Wry>, CheckMenuItem<tauri::Wry>, MenuItem<tauri::Wry>)>>,
}

/// The menu in the app's language (sent by the app once it has its language; English until then).
#[tauri::command]
pub fn tray_texts(app: AppHandle, show: String, keep: String, quit: String) {
    let cut = |s: &str| s.chars().take(60).collect::<String>();
    if let Some((a, b, c)) = app.state::<Tray>().items.lock().ok().and_then(|g| g.clone()) {
        let _ = a.set_text(cut(&show));
        let _ = b.set_text(cut(&keep));
        let _ = c.set_text(cut(&quit));
    }
}

impl Tray {
    /// Closing the main window hides it (true only with an icon to bring it back from).
    pub fn hides_on_close(&self) -> bool {
        self.shown.load(Ordering::Relaxed) && self.keep.load(Ordering::Relaxed)
    }
}

fn pref_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("tray.json"))
}

/// The remembered tick; on unless it was turned off.
pub fn read_keep(text: Option<&str>) -> bool {
    text.and_then(|t| serde_json::from_str::<serde_json::Value>(t).ok())
        .and_then(|v| v.get("keepRunning").and_then(|k| k.as_bool()))
        .unwrap_or(true)
}

fn save_keep(app: &AppHandle, keep: bool) {
    if let Some(p) = pref_file(app) {
        if let Some(dir) = p.parent() { let _ = std::fs::create_dir_all(dir); }
        let _ = std::fs::write(p, serde_json::json!({ "keepRunning": keep }).to_string());
    }
}

/// Show the main window, in front.
pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Make the tray icon. Never fails the app: no tray → `shown` stays false.
pub fn start(app: &AppHandle) {
    let state = app.state::<Tray>();
    let text = pref_file(app).and_then(|p| std::fs::read_to_string(p).ok());
    state.keep.store(read_keep(text.as_deref()), Ordering::Relaxed);
    // A missing AppIndicator library panics inside the tray crate on Linux; that is "no tray".
    let made = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| build(app)));
    match made {
        Ok(Ok(())) => state.shown.store(true, Ordering::Relaxed),
        Ok(Err(e)) => eprintln!("vexyline: no tray icon ({e})"),
        Err(_) => eprintln!("vexyline: no tray icon (the system has no tray support)"),
    }
}

fn build(app: &AppHandle<tauri::Wry>) -> tauri::Result<()> {
    let keep_now = app.state::<Tray>().keep.load(Ordering::Relaxed);
    let show = MenuItem::with_id(app, "tray-show", "Show Vexyline", true, None::<&str>)?;
    let keep = CheckMenuItem::with_id(app, "tray-keep", "Keep running when closed", true, keep_now, None::<&str>)?;
    let quit = MenuItem::with_id(app, "tray-quit", "Quit Vexyline", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &keep, &PredefinedMenuItem::separator(app)?, &quit])?;
    let mut tray = TrayIconBuilder::with_id("vexyline")
        .tooltip("Vexyline")
        .menu(&menu)
        // A left click shows the window (Windows, macOS); Linux trays open the menu, which has Show.
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "tray-show" => show_main(app),
            "tray-keep" => {
                let st = app.state::<Tray>();
                let now = !st.keep.load(Ordering::Relaxed);
                st.keep.store(now, Ordering::Relaxed);
                save_keep(app, now);
            }
            "tray-quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() { tray = tray.icon(icon.clone()); }
    tray.build(app)?;
    if let Ok(mut g) = app.state::<Tray>().items.lock() { *g = Some((show, keep, quit)); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keep_running_is_on_unless_turned_off() {
        assert!(read_keep(None));
        assert!(read_keep(Some("not json")));
        assert!(read_keep(Some(r#"{"keepRunning":true}"#)));
        assert!(!read_keep(Some(r#"{"keepRunning":false}"#)));
    }

    #[test]
    fn no_tray_never_hides_the_window() {
        let t = Tray::default();
        t.keep.store(true, Ordering::Relaxed);
        assert!(!t.hides_on_close());
        t.shown.store(true, Ordering::Relaxed);
        assert!(t.hides_on_close());
        t.keep.store(false, Ordering::Relaxed);
        assert!(!t.hides_on_close());
    }
}
