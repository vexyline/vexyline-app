//! Round 138 — "remove the border for desktop … dragging would work by header … how do we maximize
//! the window without occupying extra space … and resizing the window?". On Linux and Windows the
//! main window has no system frame by default: the app's own top edge drags it (and a double click
//! maximizes), its corners and edges resize it, and three small buttons appear in the top-right
//! corner when the pointer comes near (src/components/desktop/WindowFrame.js). Settings → General can
//! bring the system's frame back; the choice is kept in window.json. macOS keeps its own frame.

use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_runtime::ResizeDirection;

fn file(app: &AppHandle) -> Option<PathBuf> { app.path().app_config_dir().ok().map(|d| d.join("window.json")) }

/// Whether the app draws its own frame: the saved choice, else yes on Linux and Windows. Tested.
pub fn own_frame_from(saved: Option<&Value>, os: &str) -> bool {
    if os == "macos" { return false; }
    saved.and_then(|v| v["ownFrame"].as_bool()).unwrap_or(true)
}

pub fn own_frame(app: &AppHandle) -> bool {
    let saved = file(app).and_then(|f| std::fs::read(f).ok()).and_then(|b| serde_json::from_slice::<Value>(&b).ok());
    own_frame_from(saved.as_ref(), std::env::consts::OS)
}

/// The direction a resize from this edge takes. Pure — tested.
pub fn direction(edge: &str) -> Option<ResizeDirection> {
    Some(match edge {
        "n" => ResizeDirection::North, "s" => ResizeDirection::South, "e" => ResizeDirection::East, "w" => ResizeDirection::West,
        "ne" => ResizeDirection::NorthEast, "nw" => ResizeDirection::NorthWest, "se" => ResizeDirection::SouthEast, "sw" => ResizeDirection::SouthWest,
        _ => return None,
    })
}

/// minimize | maximize (toggles) | close | drag | resize (edge) | state. → { ownFrame, maximized }
#[tauri::command]
pub async fn window_ctl(window: tauri::Window, op: String, edge: Option<String>) -> Result<Value, String> {
    match op.as_str() {
        "minimize" => window.minimize().map_err(|e| e.to_string())?,
        "maximize" => { if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() }.map_err(|e| e.to_string())? }
        // Through the close request: "keep running in the tray" still hides it.
        "close" => window.close().map_err(|e| e.to_string())?,
        "drag" => window.start_dragging().map_err(|e| e.to_string())?,
        "resize" => { if let Some(d) = edge.as_deref().and_then(direction) { window.start_resize_dragging(d).map_err(|e| e.to_string())?; } }
        "state" => {}
        _ => return Err("unknown".into()),
    }
    Ok(json!({ "ownFrame": !window.is_decorated().unwrap_or(true), "maximized": window.is_maximized().unwrap_or(false), "os": std::env::consts::OS }))
}

/// The app's own frame on or off (Settings), kept for the next start.
#[tauri::command]
pub async fn window_frame(app: AppHandle, window: tauri::Window, own: bool) -> Result<Value, String> {
    let own = own && std::env::consts::OS != "macos";
    window.set_decorations(!own).map_err(|e| e.to_string())?;
    if let Some(f) = file(&app) {
        if let Some(d) = f.parent() { let _ = std::fs::create_dir_all(d); }
        let _ = std::fs::write(f, json!({ "ownFrame": own }).to_string());
    }
    Ok(json!({ "ownFrame": own }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_frame_and_its_edges() {
        assert!(own_frame_from(None, "linux"), "Linux: the app's own frame by default");
        assert!(own_frame_from(None, "windows"));
        assert!(!own_frame_from(None, "macos"), "macOS keeps its own");
        assert!(!own_frame_from(Some(&json!({ "ownFrame": false })), "linux"), "the system's, when chosen");
        assert!(matches!(direction("se"), Some(ResizeDirection::SouthEast)));
        assert!(direction("middle").is_none());
    }
}
