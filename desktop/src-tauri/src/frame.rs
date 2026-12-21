//! Round 138 — "remove the border for desktop … dragging would work by header … how do we maximize
//! the window without occupying extra space … and resizing the window?". On Linux and Windows the
//! main window has no system frame: the app's own top edge drags it (and a double click maximizes),
//! its corners and edges resize it, and its buttons appear in a strip at the top when the pointer
//! reaches the top edge (src/components/desktop/WindowFrame.js). macOS keeps its own frame.
//! Round 172: "remove this from about app" — the setting that brought the system's frame back is gone,
//! and with it window.json and the command that wrote it.

use serde_json::{json, Value};
use tauri_runtime::ResizeDirection;

/// Whether the app draws its own frame: on Linux and Windows. Tested.
pub fn own_frame_on(os: &str) -> bool { os != "macos" }

pub fn own_frame() -> bool { own_frame_on(std::env::consts::OS) }

/// The direction a resize from this edge takes. Pure — tested.
pub fn direction(edge: &str) -> Option<ResizeDirection> {
    Some(match edge {
        "n" => ResizeDirection::North, "s" => ResizeDirection::South, "e" => ResizeDirection::East, "w" => ResizeDirection::West,
        "ne" => ResizeDirection::NorthEast, "nw" => ResizeDirection::NorthWest, "se" => ResizeDirection::SouthEast, "sw" => ResizeDirection::SouthWest,
        _ => return None,
    })
}

/// Round 172 — "the maximizing button doesn't work in my i3 and minimizing as well": a tiling window
/// manager places every window itself, so minimize and maximize do nothing there and the buttons
/// only mislead. Known by the variables the window manager gives the programs it starts, or by the
/// session's name. Pure — tested.
pub fn tiling_from(var: impl Fn(&str) -> Option<String>, os: &str) -> bool {
    if os != "linux" { return false; }
    // Set by the window manager itself for everything it starts.
    if ["I3SOCK", "SWAYSOCK", "HYPRLAND_INSTANCE_SIGNATURE", "NIRI_SOCKET"].iter().any(|k| var(k).is_some_and(|v| !v.is_empty())) { return true; }
    const TILING: [&str; 14] = ["i3", "sway", "hyprland", "bspwm", "awesome", "dwm", "xmonad", "qtile", "herbstluftwm", "river", "niri", "leftwm", "spectrwm", "wayfire-tiling"];
    ["XDG_CURRENT_DESKTOP", "XDG_SESSION_DESKTOP", "DESKTOP_SESSION"].iter()
        .filter_map(|k| var(k))
        .flat_map(|v| v.to_lowercase().split([':', ';']).map(|p| p.trim().to_string()).collect::<Vec<_>>())
        .any(|name| TILING.contains(&name.as_str()))
}

fn tiling() -> bool { tiling_from(|k| std::env::var(k).ok(), std::env::consts::OS) }

/// minimize | maximize (toggles) | close | drag | resize (edge) | state.
/// → { ownFrame, maximized, fullscreen, tiling, os }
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
    Ok(json!({
        "ownFrame": !window.is_decorated().unwrap_or(true), "maximized": window.is_maximized().unwrap_or(false),
        "fullscreen": window.is_fullscreen().unwrap_or(false), "tiling": tiling(), "os": std::env::consts::OS,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_frame_and_its_edges() {
        assert!(own_frame_on("linux"), "Linux: the app's own frame");
        assert!(own_frame_on("windows"));
        assert!(!own_frame_on("macos"), "macOS keeps its own");
        assert!(matches!(direction("se"), Some(ResizeDirection::SouthEast)));
        assert!(direction("middle").is_none());
    }

    #[test]
    fn a_tiling_window_manager_is_known() {
        let env = |pairs: &'static [(&'static str, &'static str)]| move |k: &str| pairs.iter().find(|(n, _)| *n == k).map(|(_, v)| v.to_string());
        assert!(tiling_from(env(&[("I3SOCK", "/run/user/1000/i3/ipc-socket.123")]), "linux"), "i3, by its socket");
        assert!(tiling_from(env(&[("SWAYSOCK", "/run/user/1000/sway-ipc.sock")]), "linux"));
        assert!(tiling_from(env(&[("DESKTOP_SESSION", "i3")]), "linux"), "i3, by the session's name");
        assert!(tiling_from(env(&[("XDG_CURRENT_DESKTOP", "Hyprland")]), "linux"));
        assert!(tiling_from(env(&[("XDG_SESSION_DESKTOP", "bspwm")]), "linux"));
        assert!(!tiling_from(env(&[("XDG_CURRENT_DESKTOP", "ubuntu:GNOME")]), "linux"), "GNOME places windows the usual way");
        assert!(!tiling_from(env(&[("XDG_CURRENT_DESKTOP", "KDE"), ("DESKTOP_SESSION", "plasma")]), "linux"));
        assert!(!tiling_from(env(&[("I3SOCK", "")]), "linux"), "an empty variable is not a window manager");
        assert!(!tiling_from(env(&[("I3SOCK", "/x")]), "windows"), "Linux only");
        assert!(!tiling_from(env(&[]), "linux"));
    }
}
