//! Round 187: the desktop app's database on this computer's disk.
//!
//! Round 181 moved the files out of the webview (vxfs.rs); the database (rooms, messages, the Library's
//! index) stayed in the webview's own file system, inside the same 1 GiB WebKitGTK allows a site. It
//! runs in SQLite's worker, which cannot call the app; the worker sends each commit to the page through
//! a MessagePort (scripts/vendor/nativeDbBridge.js), and the page sends it here.
//!
//! A commit is a list of changed parts of one database file plus its new size. It is applied whole or
//! not at all:
//!   1. the commit is written to `<name>.vxj` beside the file (a temporary file, synced, then renamed:
//!      the journal is there complete or not at all);
//!   2. its parts are written into the file in place, the file gets its new size, synced;
//!   3. the journal is removed.
//! A crash in 1 leaves the previous commit; a crash in 2 leaves a journal that is applied again before
//! the file is next read (applying it twice gives the same bytes). Commits come one at a time (the
//! worker waits for each), and a lock keeps them in order anyway.
//!
//! The release app (tauri://localhost) and a development build (http://localhost:8081) are two origins
//! with one data folder: the first of them to start after this update moves its database here.

use std::fs::OpenOptions;
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};

static LOCK: Mutex<()> = Mutex::new(());

/// A database file's name as the page sends it (encodeURIComponent of the worker's path): letters,
/// digits and `%._-` only, not hidden, not a journal. Pure — tested.
pub fn name_ok(name: &str) -> bool {
    !name.is_empty() && name.len() <= 255 && !name.starts_with('.') && !name.ends_with(".vxj")
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"%._-".contains(&b))
}

/// A database is held in the worker's memory whole; nothing near this is real.
const MAX_SIZE: u64 = 1 << 40;

/// One commit: the file's new size and its changed parts (offset, bytes).
#[derive(Debug, PartialEq)]
pub struct Commit<'a> { pub size: u64, pub parts: Vec<(u64, &'a [u8])> }

/// The page's body: u64 size, u32 count, then per part u64 offset, u32 length, the bytes (all
/// little-endian). Anything that does not add up is refused. Pure — tested.
pub fn parse(body: &[u8]) -> Option<Commit<'_>> {
    let u64_at = |i: usize| body.get(i..i + 8).map(|b| u64::from_le_bytes(b.try_into().unwrap()));
    let u32_at = |i: usize| body.get(i..i + 4).map(|b| u32::from_le_bytes(b.try_into().unwrap()));
    let size = u64_at(0).filter(|&s| s <= MAX_SIZE)?;
    let count = u32_at(8)? as usize;
    let mut at = 12;
    let mut parts = Vec::with_capacity(count.min(1 << 16));
    for _ in 0..count {
        let off = u64_at(at)?;
        let len = u32_at(at + 8)? as usize;
        let bytes = body.get(at + 12..at + 12 + len)?;
        off.checked_add(len as u64)?;                              // an offset that overflows
        parts.push((off, bytes));
        at += 12 + len;
    }
    if at != body.len() { return None; }
    Some(Commit { size, parts })
}

/// Writes the commit's parts into `file` and gives it its size; synced. Applying it again is harmless.
pub fn apply(file: &Path, c: &Commit) -> std::io::Result<()> {
    let mut f = OpenOptions::new().create(true).truncate(false).read(true).write(true).open(file)?;
    for (off, bytes) in &c.parts {
        if *off >= c.size { continue; }                       // past the new end: nothing to keep
        let keep = ((c.size - off) as usize).min(bytes.len());
        f.seek(SeekFrom::Start(*off))?;
        f.write_all(&bytes[..keep])?;
    }
    f.set_len(c.size)?;
    f.sync_all()
}

fn journal(file: &Path) -> PathBuf {
    let mut s = file.as_os_str().to_owned();
    s.push(".vxj");
    PathBuf::from(s)
}

/// Steps 1–3 above for one commit's body. Pure on the folder — tested.
pub fn commit(file: &Path, body: &[u8]) -> Result<(), String> {
    let c = parse(body).ok_or("not a commit")?;
    let j = journal(file);
    crate::vxfs::write_atomic(&j, body, None).map_err(|e| format!("could not write the journal ({e})"))?;
    apply(file, &c).map_err(|e| format!("could not write ({e})"))?;
    let _ = std::fs::remove_file(&j);
    Ok(())
}

/// A journal left by a commit cut short is applied, then removed; one that does not parse (it never
/// could be: it is renamed into place whole) is removed. Pure on the folder — tested.
pub fn recover(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for e in entries.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if name.ends_with("vxfs-tmp") { let _ = std::fs::remove_file(&p); continue; }
        let Some(db) = name.strip_suffix(".vxj") else { continue };
        if let Ok(body) = std::fs::read(&p) {
            if let Some(c) = parse(&body) { if apply(&dir.join(db), &c).is_err() { continue; } }
        }
        let _ = std::fs::remove_file(&p);
    }
}

/// The database files and their sizes, after any cut-short commit is finished.
pub fn list(dir: &Path) -> Vec<(String, u64)> {
    recover(dir);
    let mut out: Vec<(String, u64)> = std::fs::read_dir(dir).into_iter().flatten().flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            let meta = e.metadata().ok()?;
            (meta.is_file() && name_ok(&name)).then_some((name, meta.len()))
        })
        .collect();
    out.sort();
    out
}

fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map(|d| d.join("db")).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if !name_ok(name) { return Err("not a database name".into()); }
    Ok(dir(app)?.join(name))
}

/// [[name, size]] of every database file kept.
#[tauri::command]
pub async fn vxdb_list(app: AppHandle) -> Result<Vec<(String, u64)>, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    Ok(list(&dir(&app)?))
}

#[tauri::command]
pub async fn vxdb_read(app: AppHandle, name: String) -> Result<Response, String> {
    let p = file(&app, &name)?;
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    std::fs::read(&p).map(Response::new).map_err(|e| format!("could not read ({e})"))
}

/// One commit; the body is the commit (see `parse`), the name rides in a header.
#[tauri::command]
pub async fn vxdb_write(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(body) = request.body() else { return Err("the commit is the body".into()) };
    let name = request.headers().get("vxdb-name").and_then(|v| v.to_str().ok()).ok_or("no name")?;
    let p = file(&app, name)?;
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    commit(&p, body)
}

#[tauri::command]
pub async fn vxdb_del(app: AppHandle, name: String) -> Result<(), String> {
    let p = file(&app, &name)?;
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let _ = std::fs::remove_file(journal(&p));
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body(size: u64, parts: &[(u64, &[u8])]) -> Vec<u8> {
        let mut b = size.to_le_bytes().to_vec();
        b.extend((parts.len() as u32).to_le_bytes());
        for (off, bytes) in parts {
            b.extend(off.to_le_bytes());
            b.extend((bytes.len() as u32).to_le_bytes());
            b.extend(*bytes);
        }
        b
    }

    fn tmp(tag: &str) -> PathBuf {
        let ns = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let d = std::env::temp_dir().join(format!("vxdb-{tag}-{ns}"));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn names() {
        assert!(name_ok("%2Fvexyline.db"));
        assert!(name_ok("%2Fvexyline.db-journal"));
        for bad in ["", ".hidden", "a/b", "..", "a.vxj", "a b", "a\\b", "c:x"] { assert!(!name_ok(bad), "{bad:?}"); }
        assert!(!name_ok(&"a".repeat(256)));
    }

    #[test]
    fn bodies_parse_or_are_refused() {
        let b = body(10, &[(0, b"abc"), (8, b"xy")]);
        assert_eq!(parse(&b), Some(Commit { size: 10, parts: vec![(0, &b"abc"[..]), (8, &b"xy"[..])] }));
        assert_eq!(parse(&b[..b.len() - 1]), None);                    // cut short
        let mut long = b.clone(); long.push(0);
        assert_eq!(parse(&long), None);                                 // bytes left over
        assert_eq!(parse(&body(0, &[])), Some(Commit { size: 0, parts: vec![] }));
        assert_eq!(parse(&[1, 2, 3]), None);
        let mut huge = 0u64.to_le_bytes().to_vec(); huge.extend(u32::MAX.to_le_bytes());
        assert_eq!(parse(&huge), None);                                 // a count with nothing behind it
        assert_eq!(parse(&body(4, &[(u64::MAX - 1, b"ab")])), None);    // an offset that overflows
        assert_eq!(parse(&body(1 << 41, &[])), None);                   // a size no database has
    }

    #[test]
    fn commits_apply_and_shrink() {
        let d = tmp("apply");
        let f = d.join("db");
        commit(&f, &body(6, &[(0, b"hello!")])).unwrap();
        assert_eq!(std::fs::read(&f).unwrap(), b"hello!");
        commit(&f, &body(8, &[(6, b"??")])).unwrap();
        assert_eq!(std::fs::read(&f).unwrap(), b"hello!??");
        commit(&f, &body(4, &[(2, b"LLO!")])).unwrap();              // shorter: the tail past 4 goes
        assert_eq!(std::fs::read(&f).unwrap(), b"heLL");
        assert!(!journal(&f).exists());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_commit_cut_short_is_finished_before_the_next_read() {
        let d = tmp("recover");
        let f = d.join("%2Fvexyline.db");
        commit(&f, &body(4, &[(0, b"aaaa")])).unwrap();
        // The app stopped after step 1: the journal is there, the file is still the old commit.
        crate::vxfs::write_atomic(&journal(&f), &body(6, &[(2, b"bbbb")]), None).unwrap();
        // …and a journal's temporary file from a write cut shorter still, and a stray name.
        std::fs::write(d.join(".x.vxj.1.2.vxfs-tmp"), b"half").unwrap();
        std::fs::write(d.join("odd name"), b"?").unwrap();
        assert_eq!(list(&d), vec![("%2Fvexyline.db".to_string(), 6)]);
        assert_eq!(std::fs::read(&f).unwrap(), b"aabbbb");
        assert!(!journal(&f).exists());
        assert!(!d.join(".x.vxj.1.2.vxfs-tmp").exists());
        // Applied twice (the app stopped in step 2, then again): the same bytes.
        let j = body(3, &[(0, b"zz"), (2, b"z")]);
        crate::vxfs::write_atomic(&journal(&f), &j, None).unwrap();
        apply(&f, &parse(&j).unwrap()).unwrap();
        recover(&d);
        assert_eq!(std::fs::read(&f).unwrap(), b"zzz");
        std::fs::remove_dir_all(&d).unwrap();
    }
}
