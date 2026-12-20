//! Round 137 — "some kind of overlay slightly visible for desktop apps … so when we are inside the
//! game we could see overlay of call session small and also be able to turn it off or on by shortcut
//! keys" and "shortcuts … mute the microphone … our own combinations".
//!
//! * The call overlay: a small, see-through window that stays on top, ignores the mouse (clicks go to
//!   the game under it) and sits in the corner you choose. It draws `call-overlay.html` (the app's
//!   own page, beside index.html) from what the main window sends it: who is in the call, who speaks,
//!   who is muted. Wayland places windows itself — there it appears where the desktop puts it.
//! * Global shortcuts: the ones you marked "also in other apps" (microphone, overlay) answer with the
//!   app in the background (tauri-plugin-global-shortcut: Windows, macOS, X11 — and X11 games under
//!   Wayland). Every action can also come from the command line — `vexyline --action toggleMic` —
//!   so a desktop's own keyboard settings can bind it (the Wayland way).

use serde_json::{json, Value};
use std::collections::HashMap;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

/// The actions a shortcut or `--action` may ask for (anything else is ignored).
pub const ACTIONS: [&str; 6] = ["toggleMic", "toggleCam", "toggleScreen", "toggleOverlay", "cycleLayout", "leaveCall"];

/// `--action toggleMic` / `--action=toggleMic` in a second launch's arguments. Pure — tested.
pub fn action_in(args: &[String]) -> Option<String> {
    let mut it = args.iter();
    while let Some(a) = it.next() {
        let v = if a == "--action" { it.next().cloned() } else { a.strip_prefix("--action=").map(str::to_string) };
        if let Some(v) = v { return ACTIONS.contains(&v.as_str()).then_some(v); }
    }
    None
}

/// A shortcut or the command line asked for an action: the main window does it (unseen).
pub fn fire(app: &AppHandle, action: &str) {
    if let Some(w) = app.get_webview_window("main") { let _ = w.emit("vx-shortcut", json!({ "action": action })); }
}

/// Round 139: actions that are held (push to talk) — only as global shortcuts, never from the command line.
pub const HOLD: [&str; 1] = ["pushToTalk"];
/// A held action's key went down / up.
pub fn fire_phase(app: &AppHandle, action: &str, down: bool) {
    if let Some(w) = app.get_webview_window("main") { let _ = w.emit("vx-shortcut", json!({ "action": action, "phase": if down { "down" } else { "up" } })); }
}

/// Where the overlay goes in a work area (x, y, w, h) for a corner. Pure — tested.
pub fn corner_spot(corner: &str, area: (i32, i32, u32, u32), size: (u32, u32), margin: i32) -> (i32, i32) {
    let (ax, ay, aw, ah) = area;
    let (w, h) = (size.0 as i32, size.1 as i32);
    let left = ax + margin;
    let right = ax + aw as i32 - w - margin;
    let top = ay + margin;
    let bottom = ay + ah as i32 - h - margin;
    match corner {
        "top-left" => (left, top),
        "bottom-left" => (left, bottom),
        "bottom-right" => (right, bottom),
        _ => (right, top),
    }
}

/// Round 138 ("the overlay is not going perfectly to the corner, the box has a stroke or shadow …
/// make it almost transparent … visible but not occupying space … drag it?"): the window is exactly
/// the size of what it shows (no see-through margin a desktop without transparency would paint), its
/// web page has no background of its own, and it can be moved: "move it" lets it take the mouse, you
/// drag it, its place is kept ("custom").
const W: u32 = 208;

/// The overlay's height for this many people (header, rows, "+N"). Pure — tested.
pub fn height_for(people: usize) -> u32 {
    let rows = people.min(8) as u32;
    10 + 22 + rows * 24 + if people > 8 { 18 } else { 0 } + 8
}

fn place_file(app: &AppHandle) -> Option<std::path::PathBuf> { app.path().app_config_dir().ok().map(|d| d.join("overlay.json")) }
fn saved_place(app: &AppHandle) -> Option<(i32, i32)> {
    let v: Value = serde_json::from_slice(&std::fs::read(place_file(app)?).ok()?).ok()?;
    Some((v["x"].as_i64()? as i32, v["y"].as_i64()? as i32))
}
/// Where it was dragged (kept for "custom").
pub fn keep_place(app: &AppHandle, x: i32, y: i32) {
    if let Some(f) = place_file(app) {
        if let Some(d) = f.parent() { let _ = std::fs::create_dir_all(d); }
        let _ = std::fs::write(f, json!({ "x": x, "y": y }).to_string());
    }
}

/// Round 138 ("the overlay shouldn't be displayed when we are on the Vexyline window"): hidden while
/// the app's own window has the focus — the call is right there — and back when you leave it.
static MOVING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static MAIN_FOCUSED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

/// Shown or hidden for where the focus is. Pure — tested.
pub fn shown_when(main_focused: bool, moving: bool) -> bool { moving || !main_focused }

pub fn main_focus(app: &AppHandle, focused: bool) {
    use std::sync::atomic::Ordering;
    MAIN_FOCUSED.store(focused, Ordering::Relaxed);
    if let Some(w) = app.get_webview_window("overlay") {
        if shown_when(focused, MOVING.load(Ordering::Relaxed)) { let _ = w.show(); } else { let _ = w.hide(); }
    }
}

fn corner_of() -> &'static std::sync::Mutex<String> {
    static C: std::sync::OnceLock<std::sync::Mutex<String>> = std::sync::OnceLock::new();
    C.get_or_init(|| std::sync::Mutex::new("top-right".into()))
}

fn place(app: &AppHandle, w: &tauri::WebviewWindow, h: u32) {
    let corner = corner_of().lock().map(|c| c.clone()).unwrap_or_default();
    if corner == "custom" {
        if let Some((x, y)) = saved_place(app) { let _ = w.set_position(tauri::PhysicalPosition::new(x, y)); return; }
    }
    if let Ok(Some(m)) = w.primary_monitor().or_else(|_| w.current_monitor()) {
        let s = m.scale_factor();
        let wa = m.work_area();
        let size = ((W as f64 * s) as u32, (h as f64 * s) as u32);
        let (x, y) = corner_spot(&corner, (wa.position.x, wa.position.y, wa.size.width, wa.size.height), size, (12.0 * s) as i32);
        let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

/// The overlay on (in this corner, or where you dragged it: "custom") or off; `moving`: it takes the
/// mouse so you can drag it.
#[tauri::command]
pub async fn overlay_show(app: AppHandle, on: bool, corner: Option<String>, moving: Option<bool>) -> Result<(), String> {
    let existing = app.get_webview_window("overlay");
    if !on {
        if let Some(w) = existing { let _ = w.destroy(); }
        return Ok(());
    }
    if let Ok(mut c) = corner_of().lock() { *c = corner.unwrap_or_else(|| "top-right".into()); }
    let h = height_for(2);
    let w = match existing {
        Some(w) => w,
        None => WebviewWindowBuilder::new(&app, "overlay", WebviewUrl::App("call-overlay.html".into()))
            .title("Vexyline call")
            .inner_size(W as f64, h as f64)
            .resizable(false)
            .decorations(false)
            .transparent(true)
            // No colour of its own under the page (WebKitGTK painted it light, a box around the card).
            .background_color(tauri::window::Color(0, 0, 0, 0))
            .shadow(false)
            .always_on_top(true)
            .visible_on_all_workspaces(true)
            .skip_taskbar(true)
            .focused(false)
            .build()
            .map_err(|e| e.to_string())?,
    };
    let moving = moving.unwrap_or(false);
    MOVING.store(moving, std::sync::atomic::Ordering::Relaxed);
    // Clicks go through it, to the game or app under it — except while you move it.
    let _ = w.set_ignore_cursor_events(!moving);
    place(&app, &w, h);
    let main_focused = app.get_webview_window("main").and_then(|m| m.is_focused().ok()).unwrap_or(false);
    MAIN_FOCUSED.store(main_focused, std::sync::atomic::Ordering::Relaxed);
    if shown_when(main_focused, moving) { let _ = w.show(); } else { let _ = w.hide(); }
    let _ = app.emit_to("overlay", "vx-overlay-moving", json!({ "moving": moving }));
    Ok(())
}

/// What the overlay shows now (the main window sends it whenever the call changes): drawn, and the
/// window made exactly its size.
#[tauri::command]
pub async fn overlay_state(app: AppHandle, state: Value) {
    let Some(w) = app.get_webview_window("overlay") else { return };
    let n = state["people"].as_array().map(|a| a.len()).unwrap_or(0);
    let h = height_for(n);
    if w.inner_size().ok().map(|s| s.height) != w.scale_factor().ok().map(|f| (h as f64 * f) as u32) {
        let _ = w.set_size(tauri::LogicalSize::new(W as f64, h as f64));
        place(&app, &w, h);
    }
    let _ = app.emit_to("overlay", "vx-overlay", state);
}

/// Your global shortcuts: { action: "CommandOrControl+Shift+M" }. → { action: why it couldn't be
/// registered } (empty: all of them work), plus whether this is Wayland (where they reach the app only
/// from X11 windows — the command line is the way there).
#[tauri::command]
pub async fn shortcuts_global(app: AppHandle, map: HashMap<String, String>) -> Value {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut failed = serde_json::Map::new();
    for (action, accel) in map {
        let hold = HOLD.contains(&action.as_str());
        if (!ACTIONS.contains(&action.as_str()) && !hold) || accel.len() > 64 { continue; }
        let a = action.clone();
        let r = gs.on_shortcut(accel.as_str(), move |app, _sc, ev| {
            if hold { fire_phase(app, &a, ev.state == ShortcutState::Pressed); }
            else if ev.state == ShortcutState::Pressed { fire(app, &a); }
        });
        if let Err(e) = r { failed.insert(action, Value::String(e.to_string())); }
    }
    let wayland = cfg!(target_os = "linux") && std::env::var_os("WAYLAND_DISPLAY").is_some();
    json!({ "failed": failed, "wayland": wayland })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn actions_from_the_command_line() {
        let a = |v: &[&str]| action_in(&v.iter().map(|s| s.to_string()).collect::<Vec<_>>());
        assert_eq!(a(&["vexyline", "--action", "toggleMic"]).as_deref(), Some("toggleMic"));
        assert_eq!(a(&["vexyline", "--action=toggleOverlay"]).as_deref(), Some("toggleOverlay"));
        assert_eq!(a(&["vexyline", "--action", "rm -rf"]), None, "only the known actions");
        assert_eq!(a(&["vexyline", "vexyline://room/1"]), None);
        assert_eq!(a(&["vexyline", "--action"]), None);
        assert_eq!(a(&["vexyline", "--action", "pushToTalk"]), None, "a held action has no command line (nothing to let go of)");
    }

    #[test]
    fn hidden_while_the_app_has_the_focus() {
        assert!(!shown_when(true, false), "in Vexyline: the call is right there");
        assert!(shown_when(false, false), "in a game: shown");
        assert!(shown_when(true, true), "being moved: shown");
    }

    #[test]
    fn the_overlay_is_the_size_of_what_it_shows() {
        assert_eq!(height_for(0), 40);
        assert_eq!(height_for(2), 88);
        assert_eq!(height_for(8), height_for(20) - 18, "past eight: a \"+N\" line");
    }

    #[test]
    fn the_overlay_sits_in_its_corner() {
        let area = (0, 32, 1920, 1048);   // a top bar of 32 px
        assert_eq!(corner_spot("top-right", area, (260, 320), 16), (1920 - 260 - 16, 48));
        assert_eq!(corner_spot("top-left", area, (260, 320), 16), (16, 48));
        assert_eq!(corner_spot("bottom-left", area, (260, 320), 16), (16, 32 + 1048 - 320 - 16));
        assert_eq!(corner_spot("bottom-right", area, (260, 320), 16), (1920 - 260 - 16, 32 + 1048 - 320 - 16));
        assert_eq!(corner_spot("anything", area, (260, 320), 16), corner_spot("top-right", area, (260, 320), 16));
    }
}
