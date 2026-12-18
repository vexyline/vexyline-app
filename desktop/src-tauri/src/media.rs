//! "Save to gallery" on the desktop app (round 130): a picture or video into Pictures/Vexyline (Downloads
//! when there is no Pictures folder), under a name of its own, then shown in its folder ("when it is saved
//! it should open like show in folder"). The browser's download had no such place, and on Linux the
//! media library the phones use does not exist.

use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

/// A file name that stays inside the folder. Pure — tested.
pub fn safe_name(name: &str) -> String {
    let s: String = name.chars().map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { ' ' } else { c }).collect();
    // No leading dots (a hidden file, or "..") — however they are spaced.
    let s = s.trim_start_matches(|c: char| c == '.' || c.is_whitespace()).trim_end();
    if s.is_empty() { "picture".into() } else { s.chars().take(120).collect() }
}

/// `name` in `dir`, or "name (2).ext", "name (3).ext"… when taken. Pure on the folder's contents.
pub fn free_path(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() { return first; }
    let (stem, ext) = match name.rfind('.') { Some(i) if i > 0 => (&name[..i], &name[i..]), _ => (name, "") };
    (2..10_000).map(|n| dir.join(format!("{stem} ({n}){ext}"))).find(|p| !p.exists()).unwrap_or(first)
}

/// The same picture saved before under this name ("name", "name (2)"…), or None. Pure on the folder.
/// Round 132: saving it again shows the one already there instead of making "name (2)".
pub fn same_saved(dir: &Path, name: &str, bytes: &[u8]) -> Option<PathBuf> {
    let (stem, ext) = match name.rfind('.') { Some(i) if i > 0 => (&name[..i], &name[i..]), _ => (name, "") };
    let names = std::iter::once(name.to_string()).chain((2..10_000).map(|n| format!("{stem} ({n}){ext}")));
    for n in names {
        let p = dir.join(n);
        let Ok(meta) = std::fs::metadata(&p) else { return None };   // the first free name: none further
        if meta.len() == bytes.len() as u64 && std::fs::read(&p).map(|b| b == bytes).unwrap_or(false) { return Some(p); }
    }
    None
}

fn saved_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app.path().picture_dir().or_else(|_| app.path().download_dir()).map_err(|_| "no Pictures or Downloads folder".to_string())?;
    Ok(base.join("Vexyline"))
}

/// A path inside the app's own folder (Pictures/Vexyline), nowhere else. Pure on the two paths.
pub fn inside(dir: &Path, path: &Path) -> bool {
    match (dir.canonicalize(), path.canonicalize()) { (Ok(d), Ok(p)) => p.starts_with(&d) && p != d, _ => false }
}

#[tauri::command]
pub async fn media_save(app: AppHandle, name: String, data: String, reveal: bool) -> Result<String, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|e| format!("not a file ({e})"))?;
    let dir = saved_dir(&app)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = safe_name(&name);
    let path = match same_saved(&dir, &name, &bytes) {
        Some(p) => p,
        None => { let p = free_path(&dir, &name); std::fs::write(&p, bytes).map_err(|e| format!("could not write ({e})"))?; p }
    };
    if reveal { let _ = app.opener().reveal_item_in_dir(&path); }
    Ok(path.to_string_lossy().to_string())
}

/// "Show in folder" for a picture saved before (round 132): only inside Pictures/Vexyline; false when
/// the file is no longer there.
#[tauri::command]
pub async fn media_reveal(app: AppHandle, path: String) -> Result<bool, String> {
    let dir = saved_dir(&app)?;
    let p = PathBuf::from(&path);
    if !p.is_file() || !inside(&dir, &p) { return Ok(false); }
    app.opener().reveal_item_in_dir(&p).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_the_folder() {
        let n = safe_name("../../etc/passwd");
        assert!(!n.contains('/') && !n.starts_with('.'), "{n}");
        assert!(!safe_name("a/b\\c:d.png").contains('/') && !safe_name("a/b\\c:d.png").contains('\\'));
        assert_eq!(safe_name(""), "picture");
        assert_eq!(safe_name("..."), "picture");
        let d = std::env::temp_dir().join(format!("vx-media-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        assert_eq!(free_path(&d, "a.png"), d.join("a.png"));
        std::fs::write(d.join("a.png"), b"x").unwrap();
        assert_eq!(free_path(&d, "a.png"), d.join("a (2).png"));
        // Round 132: the same picture again → the one there; another picture → a free name.
        assert_eq!(same_saved(&d, "a.png", b"x"), Some(d.join("a.png")));
        assert_eq!(same_saved(&d, "a.png", b"y"), None);
        std::fs::write(d.join("a (2).png"), b"y").unwrap();
        assert_eq!(same_saved(&d, "a.png", b"y"), Some(d.join("a (2).png")));
        // Show in folder: only inside the app's folder.
        assert!(inside(&d, &d.join("a.png")));
        assert!(!inside(&d, &d.join("../")));
        assert!(!inside(&d, &std::env::temp_dir()));
        assert!(!inside(&d, &d.join("missing.png")));
        let _ = std::fs::remove_dir_all(&d);
    }
}
