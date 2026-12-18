//! UPDATES (round 118): the app updates itself from the project's GitHub releases — Windows, macOS
//! and the Linux AppImage. Each update is signed; the app checks the signature with the public key
//! it was built with (plugins.updater.pubkey — CI writes it into tauri.updater.conf.json with
//! scripts/updater-config.mjs) and refuses one signed for another version (no downgrades). Built
//! without a key: no updates.
//!
//! The .deb and .rpm (and the AUR package) are updated the system's way: the app only says a new
//! version is out and where to get it.
//!
//! VEXYLINE_UPDATE_URL: another latest.json (a mirror, or desktop/tests/update_e2e.py). Only https,
//! and the update must still carry this build's signature.
use std::sync::Mutex;

use serde::Serialize;
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tauri_plugin_updater::UpdaterExt;

static HAS_KEY: std::sync::OnceLock<bool> = std::sync::OnceLock::new();

/// Whether this build carries an update key (the app's own config). Pure — tested.
pub fn key_in(plugins: &serde_json::Value) -> bool {
    plugins.get("updater").and_then(|u| u.get("pubkey")).and_then(|k| k.as_str()).is_some_and(|k| !k.trim().is_empty())
}

#[derive(Default)]
pub struct Pending(Mutex<Option<tauri_plugin_updater::Update>>);

#[derive(Serialize, Clone)]
pub struct Found { pub version: String, pub current: String, pub notes: Option<String>, pub date: Option<String>, pub how: &'static str }

/// How this copy updates: "self" (it installs the update), "system" (a .deb / .rpm / AUR package —
/// the system's package manager does), "off" (built without a key). Pure — tested.
pub fn how(has_key: bool, os: &str, appimage: bool) -> &'static str {
    if !has_key { return "off"; }
    if os == "linux" && !appimage { return "system"; }
    "self"
}

fn this_how() -> &'static str { how(*HAS_KEY.get().unwrap_or(&false), std::env::consts::OS, std::env::var_os("APPIMAGE").is_some()) }

/// The plugin, when the app was built with a key (`plugins`: the app's config).
pub fn plugin<R: tauri::Runtime>(plugins: &serde_json::Value) -> Option<tauri::plugin::TauriPlugin<R, tauri_plugin_updater::Config>> {
    let has = key_in(plugins);
    let _ = HAS_KEY.set(has);
    has.then(|| tauri_plugin_updater::Builder::new().build())
}

#[tauri::command]
pub async fn update_check(app: AppHandle, pending: State<'_, Pending>) -> Result<Option<Found>, String> {
    let how = this_how();
    if how == "off" { return Ok(None); }
    let mut b = app.updater_builder();
    if let Some(url) = std::env::var("VEXYLINE_UPDATE_URL").ok().and_then(|u| u.parse::<tauri::Url>().ok()).filter(|u| u.scheme() == "https") {
        b = b.endpoints(vec![url]).map_err(|e| e.to_string())?;
    }
    let up = b.build().map_err(|e| e.to_string())?;
    let Some(u) = up.check().await.map_err(|e| e.to_string())? else { return Ok(None) };
    let found = Found {
        version: u.version.clone(), current: u.current_version.clone(), notes: u.body.clone(),
        date: u.date.map(|d| d.to_string()), how,
    };
    if let Ok(mut p) = pending.0.lock() { *p = Some(u); }
    Ok(Some(found))
}

#[derive(Serialize, Clone)]
pub struct Got { pub done: u64, pub total: Option<u64> }

/// Downloads the update found, checks its signature, installs it and restarts the app.
#[tauri::command]
pub async fn update_install(app: AppHandle, pending: State<'_, Pending>, on_progress: Channel<Got>) -> Result<(), String> {
    if this_how() != "self" { return Err("this copy is updated by the system's package manager".into()); }
    let u = pending.0.lock().map_err(|e| e.to_string())?.take().ok_or("no update to install — check again")?;
    let mut done = 0u64;
    let a2 = app.clone();
    // Downloaded: the model engine stops before the install (Windows cannot replace files in use,
    // and its installer ends this app).
    u.download_and_install(|n, total| { done += n as u64; let _ = on_progress.send(Got { done, total }); }, move || crate::engine::stop_now(&a2))
        .await.map_err(|e| e.to_string())?;
    app.restart();
}

pub fn manage(app: &tauri::App) { app.manage(Pending::default()); }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn who_installs_updates() {
        assert_eq!(how(false, "windows", false), "off", "no key, no updates");
        assert_eq!(how(true, "windows", false), "self");
        assert_eq!(how(true, "macos", false), "self");
        assert_eq!(how(true, "linux", true), "self", "the AppImage replaces itself");
        assert_eq!(how(true, "linux", false), "system", ".deb, .rpm, AUR: the package manager");
        assert!(!key_in(&serde_json::json!({ "updater": { "pubkey": "" } })), "the repository's config: no key");
        assert!(key_in(&serde_json::json!({ "updater": { "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6" } })));
        assert!(!key_in(&serde_json::json!({})));
    }
}
