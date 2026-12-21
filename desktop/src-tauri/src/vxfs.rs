//! Round 181: the desktop app's files on this computer's disk.
//!
//! The desktop app is the web build, and the web build kept every file (pictures, recordings, projects,
//! the Library's documents) in the webview's IndexedDB. WebKitGTK gives a site 1 GiB there
//! (`WebKitWebsiteDataManager:origin-storage-ratio`, construct-only, default "1 GiB"); past it a write
//! fails with QuotaExceededError. The app wrote behind and did not hear the failure: the file stayed in
//! memory for the session and was gone after a restart. Here the files live in the app's own data folder
//! (`<app data>/files/…`, the same tree as the app's paths), with no limit but the disk.
//!
//! The web side (src/platform/web/file-system.js) still keeps what it reads synchronously in memory; this
//! is only where it is kept between runs. Paths are checked here, whatever the page sends: a path is
//! inside `files/` or it is refused.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, UNIX_EPOCH};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};

/// The app's path ("/document/library/a.jpg") as a relative path under `files/`, or None when any part
/// of it could leave the folder or name something odd. Pure — tested.
pub fn rel(path: &str) -> Option<PathBuf> {
    if path.len() > 1024 || path.contains('\0') || path.contains('\\') { return None; }
    let mut out = PathBuf::new();
    for part in path.split('/').filter(|p| !p.is_empty()) {
        if part == "." || part == ".." || part.len() > 255 || part.contains(':') { return None; }
        out.push(part);
    }
    if out.as_os_str().is_empty() { None } else { Some(out) }
}

fn root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map(|d| d.join("files")).map_err(|e| e.to_string())
}

fn full(app: &AppHandle, path: &str) -> Result<PathBuf, String> {
    let r = rel(path).ok_or_else(|| "not a file path".to_string())?;
    Ok(root(app)?.join(r))
}

static TMP: AtomicU64 = AtomicU64::new(0);

/// Writes `bytes` to `dest` through a temporary file beside it: a crash mid-write leaves the old copy.
pub fn write_atomic(dest: &Path, bytes: &[u8], mtime_ms: Option<u64>) -> std::io::Result<()> {
    let dir = dest.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir)?;
    let name = dest.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let tmp = dir.join(format!(".{name}.{}.{}.vxfs-tmp", std::process::id(), TMP.fetch_add(1, Ordering::Relaxed)));
    {
        let f = std::fs::File::create(&tmp)?;
        use std::io::Write;
        let mut w = std::io::BufWriter::new(&f);
        w.write_all(bytes)?;
        w.flush()?;
        drop(w);
        if let Some(ms) = mtime_ms { let _ = f.set_modified(UNIX_EPOCH + Duration::from_millis(ms)); }
        f.sync_all()?;
    }
    std::fs::rename(&tmp, dest)
}

/// Every file under `dir`: (app path, size, mtime in ms). Pure on the folder — tested.
pub fn walk(dir: &Path) -> Vec<(String, u64, u64)> {
    let mut out = Vec::new();
    let mut stack = vec![(dir.to_path_buf(), String::new())];
    while let Some((d, prefix)) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Ok(meta) = e.metadata() else { continue };
            let path = format!("{prefix}/{name}");
            if meta.is_dir() { stack.push((e.path(), path)); continue; }
            if name.ends_with("vxfs-tmp") { continue; }        // a write cut short
            let ms = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
            out.push((path, meta.len(), ms));
        }
    }
    out.sort();
    out
}

/// The order the page made its changes in: `seq` (the page's own counter, rising) per path. The
/// commands run in parallel, so an older write could land after a newer one; one that comes late is
/// dropped. Writes are serialised by the same lock.
static LAST: Mutex<Option<HashMap<PathBuf, u64>>> = Mutex::new(None);

/// Applies `op` for `path` unless a change with a later `seq` was applied already. Pure on the map.
pub fn in_order<T>(path: &Path, seq: u64, op: impl FnOnce() -> Result<T, String>) -> Result<Option<T>, String> {
    let mut g = LAST.lock().unwrap_or_else(|e| e.into_inner());
    let map = g.get_or_insert_with(HashMap::new);
    if map.get(path).is_some_and(|&last| last > seq) { return Ok(None); }
    let out = op()?;
    map.insert(path.to_path_buf(), seq);
    Ok(Some(out))
}

/// A file's bytes, from the page: the body is the bytes; the path, its time and the page's order ride
/// in headers.
#[tauri::command]
pub async fn vxfs_put(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("the file's bytes are the body".into()) };
    let header = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(str::to_string);
    let path = header("vxfs-path").ok_or("no path")?;
    let path = percent_decode(&path).ok_or("a path that does not decode")?;
    let mtime = header("vxfs-mtime").and_then(|v| v.parse::<f64>().ok()).filter(|v| *v >= 0.0).map(|v| v as u64);
    let seq = header("vxfs-seq").and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
    let dest = full(&app, &path)?;
    in_order(&dest, seq, || write_atomic(&dest, bytes, mtime).map_err(|e| format!("could not write ({e})"))).map(|_| ())
}

#[tauri::command]
pub async fn vxfs_get(app: AppHandle, path: String) -> Result<Response, String> {
    let p = full(&app, &path)?;
    std::fs::read(&p).map(Response::new).map_err(|e| format!("could not read ({e})"))
}

#[tauri::command]
pub async fn vxfs_del(app: AppHandle, path: String, seq: Option<u64>) -> Result<(), String> {
    let p = full(&app, &path)?;
    in_order(&p, seq.unwrap_or(0), || match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }).map(|_| ())
}

/// Every file kept: [[path, size, mtime ms]].
#[tauri::command]
pub async fn vxfs_list(app: AppHandle) -> Result<Vec<(String, u64, u64)>, String> {
    Ok(walk(&root(&app)?))
}

/// Free space on the disk that holds the files (Settings → Data and storage), in bytes.
#[tauri::command]
pub async fn vxfs_free(app: AppHandle) -> Result<Option<u64>, String> {
    let dir = root(&app)?;
    let _ = std::fs::create_dir_all(&dir);
    let dir = dir.canonicalize().unwrap_or(dir);
    let disks = sysinfo::Disks::new_with_refreshed_list().map_err(|e| e.to_string())?;
    // The disk whose mount point is the longest prefix of the folder.
    Ok(disks.iter().filter(|d| dir.starts_with(d.mount_point())).max_by_key(|d| d.mount_point().as_os_str().len()).map(|d| d.available_space()))
}

/// Round 185: Settings → Data and storage → "Open the folder": where the files are, in the file manager —
/// to see them, or to back them up. The folder is made first (a new install has none yet).
#[tauri::command]
pub async fn vxfs_reveal(app: AppHandle) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let dir = root(&app)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let shown = dir.to_string_lossy().to_string();
    app.opener().open_path(shown.clone(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(shown)
}

/// The folder's path, for Settings to show (round 185).
#[tauri::command]
pub async fn vxfs_root(app: AppHandle) -> Result<String, String> {
    Ok(root(&app)?.to_string_lossy().to_string())
}

/// `%XX` escapes back to bytes, then UTF-8 (encodeURIComponent's output). Pure — tested.
pub fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = std::str::from_utf8(b.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else { out.push(b[i]); i += 1; }
    }
    String::from_utf8(out).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn now_ms() -> u64 { std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

    #[test]
    fn paths_stay_in_the_folder() {
        assert_eq!(rel("/document/library/a.jpg"), Some(PathBuf::from("document/library/a.jpg")));
        assert_eq!(rel("//document///b.txt"), Some(PathBuf::from("document/b.txt")));
        assert_eq!(rel("/document/.hidden"), Some(PathBuf::from("document/.hidden")));
        for bad in ["", "/", "/document/../../etc/passwd", "/../x", "/./x", "/a\\b", "/c:/x", "/a\0b"] {
            assert_eq!(rel(bad), None, "{bad:?}");
        }
        assert_eq!(rel(&format!("/{}", "a".repeat(256))), None);
    }

    #[test]
    fn written_listed_read_and_removed() {
        let dir = std::env::temp_dir().join(format!("vxfs-test-{}", now_ms()));
        let dest = dir.join("document/library/a.bin");
        write_atomic(&dest, b"hello", Some(1_700_000_000_000)).unwrap();
        write_atomic(&dest, b"hello again", Some(1_700_000_000_500)).unwrap();
        std::fs::write(dir.join("document/library/.b.bin.1.2.vxfs-tmp"), b"cut short").unwrap();
        let list = walk(&dir);
        assert_eq!(list, vec![("/document/library/a.bin".to_string(), 11, 1_700_000_000_500)]);
        assert_eq!(std::fs::read(&dest).unwrap(), b"hello again");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_late_older_change_is_dropped() {
        let p = PathBuf::from(format!("/tmp/vxfs-order-{}", now_ms()));
        assert_eq!(in_order(&p, 5, || Ok(1)), Ok(Some(1)));
        assert_eq!(in_order(&p, 3, || Ok(2)), Ok(None));          // older: dropped
        assert_eq!(in_order(&p, 5, || Ok(3)), Ok(Some(3)));       // the same change again: done
        assert_eq!(in_order(&p, 9, || Err::<u8, _>("disk full".to_string())), Err("disk full".to_string()));
        assert_eq!(in_order(&p, 6, || Ok(4)), Ok(Some(4)));       // a failure did not move the mark
    }

    #[test]
    fn headers_decode() {
        assert_eq!(percent_decode("%2Fdocument%2Fla%20f%C3%A9e.txt").as_deref(), Some("/document/la fée.txt"));
        assert_eq!(percent_decode("%2"), None);
        assert_eq!(percent_decode("%ZZ"), None);
    }
}
