//! GGUF MODELS ON THIS COMPUTER (round 117). Each model has its own folder in the app's data folder
//! (`<data>/models/<id>/`): its file(s) and `meta.json`. A download comes only from Hugging Face
//! (`https://huggingface.co/<repo>/resolve/main/<file>`), resumes where it stopped, and each part is
//! checked against the SHA-256 Hugging Face lists for it; a wrong file is deleted, never used. A file
//! you add is used where it is (nothing copied).
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub repo: Option<String>,
    #[serde(default)]
    pub quant: Option<String>,
    pub size: u64,
    pub path: String,
    #[serde(default)]
    pub external: bool,
    #[serde(default)]
    pub license: Option<String>,
    pub added_at: String,
    #[serde(default)]
    pub complete: bool,
    /// The model's architecture, read from the file's header (round 137): a speech or picture model
    /// is shown as one, and is not started as a chat model.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub arch: Option<String>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Part { pub url: String, pub path: String, #[serde(default)] pub size: u64, #[serde(default)] pub sha256: Option<String> }

#[derive(Deserialize, Clone, Debug)]
pub struct Spec {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub repo: Option<String>,
    #[serde(default)]
    pub quant: Option<String>,
    #[serde(default)]
    pub license: Option<String>,
    pub parts: Vec<Part>,
}

#[derive(Serialize, Clone)]
pub struct Progress { pub done: u64, pub total: u64 }

/// Downloads running now: id → "stop" flag.
#[derive(Default)]
pub struct Downloads(Mutex<HashMap<String, Arc<AtomicBool>>>);

const HF: &str = "https://huggingface.co/";

/// A model's folder name: its id with only safe characters. Pure — tested.
pub fn folder_of(id: &str) -> String {
    let s: String = id.chars().map(|c| if c.is_ascii_alphanumeric() || "._-".contains(c) { c } else { '_' }).collect();
    s.trim_start_matches('.').chars().take(120).collect()
}

/// A part's address is one of Hugging Face's, for a .gguf file of a repository (nothing else is
/// downloaded, whatever the app asks). Pure — tested.
pub fn url_ok(url: &str) -> bool {
    let Some(rest) = url.strip_prefix(HF) else { return false };
    let path = rest.split(['?', '#']).next().unwrap_or("");
    let segs: Vec<&str> = path.split('/').collect();
    segs.len() >= 5 && segs[2] == "resolve" && !segs.iter().any(|s| s.is_empty() || *s == ".." || *s == "." || s.contains('\\'))
        && path.to_ascii_lowercase().ends_with(".gguf")
}

/// The file name a part is kept under (its last segment, made safe). Pure — tested.
pub fn file_name_of(path: &str) -> String {
    let last = path.rsplit('/').next().unwrap_or("model.gguf");
    let s: String = last.chars().map(|c| if c.is_ascii_alphanumeric() || "._-".contains(c) { c } else { '_' }).collect();
    let s = s.trim_start_matches('.').to_string();
    if s.is_empty() { "model.gguf".into() } else { s }
}

pub fn root(app: &AppHandle) -> Result<PathBuf, String> {
    // VEXYLINE_MODELS_DIR: another folder for the files (a bigger disk; the tests).
    if let Ok(d) = std::env::var("VEXYLINE_MODELS_DIR") { if !d.trim().is_empty() { return Ok(PathBuf::from(d)); } }
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("models"))
}

/// Every complete model in a folder of models. Pure but for the disk — tested.
pub fn list_in(root: &Path) -> Vec<Model> {
    let mut out = Vec::new();
    let Ok(rd) = std::fs::read_dir(root) else { return out };
    for e in rd.flatten() {
        let meta = e.path().join("meta.json");
        let Ok(text) = std::fs::read_to_string(&meta) else { continue };
        let Ok(m) = serde_json::from_str::<Model>(&text) else { continue };
        if m.complete && Path::new(&m.path).exists() {
            let mut m = m;
            if m.arch.is_none() { m.arch = architecture(Path::new(&m.path)); }
            out.push(m);
        }
    }
    out.sort_by(|a, b| b.added_at.cmp(&a.added_at));
    out
}

/// `general.architecture` from a GGUF file's header (only the header is read; a damaged or hostile
/// file gives None, never a large allocation). Tested.
pub fn architecture(path: &Path) -> Option<String> {
    use std::io::Read;
    let mut f = std::fs::File::open(path).ok()?;
    let mut head = vec![0u8; 256 * 1024];
    let mut n = 0;
    while n < head.len() { match f.read(&mut head[n..]) { Ok(0) => break, Ok(k) => n += k, Err(_) => return None } }
    head.truncate(n);
    arch_in(&head)
}

/// The same, from the file's first bytes. Pure — tested.
pub fn arch_in(b: &[u8]) -> Option<String> {
    struct R<'a> { b: &'a [u8], i: usize }
    impl R<'_> {
        fn take(&mut self, n: usize) -> Option<&[u8]> { let s = self.b.get(self.i..self.i.checked_add(n)?)?; self.i += n; Some(s) }
        fn u32(&mut self) -> Option<u32> { Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?)) }
        fn u64(&mut self) -> Option<u64> { Some(u64::from_le_bytes(self.take(8)?.try_into().ok()?)) }
        fn str(&mut self) -> Option<&str> { let n = self.u64()?; if n > 65_536 { return None; } std::str::from_utf8(self.take(n as usize)?).ok() }
        fn skip(&mut self, t: u32, depth: u8) -> Option<()> {
            match t {
                0 | 1 | 7 => { self.take(1)?; }
                2 | 3 => { self.take(2)?; }
                4 | 5 | 6 => { self.take(4)?; }
                10 | 11 | 12 => { self.take(8)?; }
                8 => { self.str()?; }
                9 => {
                    if depth > 2 { return None; }
                    let et = self.u32()?; let n = self.u64()?;
                    let width = match et { 0 | 1 | 7 => 1, 2 | 3 => 2, 4 | 5 | 6 => 4, 10 | 11 | 12 => 8, _ => 0 };
                    if width > 0 { self.take((n as usize).checked_mul(width)?)?; } else { for _ in 0..n.min(1 << 20) { self.skip(et, depth + 1)?; } }
                }
                _ => return None,
            }
            Some(())
        }
    }
    let mut r = R { b, i: 0 };
    if r.take(4)? != b"GGUF" { return None; }
    let version = r.u32()?;
    if version < 2 { return None; }
    r.u64()?;   // tensors
    let kvs = r.u64()?;
    for _ in 0..kvs.min(4096) {
        let key = r.str()?.to_string();
        let t = r.u32()?;
        if key == "general.architecture" && t == 8 {
            let a = r.str()?;
            return (!a.is_empty() && a.len() <= 64).then(|| a.to_string());
        }
        r.skip(t, 0)?;
    }
    None
}

/// What a model is when it is not a chat model llama.cpp's server answers with: "speech",
/// "picture" or "embedding" (None: a chat model, or one not known). Pure — tested.
pub fn not_chat(arch: &str) -> Option<&'static str> {
    let a = arch.to_ascii_lowercase();
    if a.contains("asr") || a.contains("whisper") || a.contains("tts") || a.contains("wav") || a.contains("audio") || a == "parakeet" || a == "moonshine" { return Some("speech"); }
    if a == "clip" || a.contains("diffusion") || a.starts_with("sd") || a == "flux" || a.contains("vae") { return Some("picture"); }
    if a.contains("bert") || a == "t5encoder" || a.contains("embed") { return Some("embedding"); }
    None
}

pub fn find(app: &AppHandle, id: &str) -> Result<Model, String> {
    list_in(&root(app)?).into_iter().find(|m| m.id == id).ok_or_else(|| "that model is not on this computer".to_string())
}

fn now() -> String {
    let s = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    format!("{s}")
}

#[tauri::command]
pub async fn models_info(app: AppHandle) -> Result<serde_json::Value, String> {
    let ram = sysinfo::System::new().map(|mut s| { s.refresh_memory(); s.total_memory() }).ok().filter(|n| *n > 0);
    let found = crate::engine::find_server(&app);
    let gpus = match &found { Some(exe) => crate::engine::gpus(exe).await, None => vec![] };
    Ok(serde_json::json!({
        "gpus": gpus,
        "ram": ram,
        "cpus": std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1),
        "os": std::env::consts::OS, "arch": std::env::consts::ARCH,
        "engine": { "found": found.is_some(), "where": found.map(|p| p.to_string_lossy().to_string()) },
        "dir": root(&app)?.to_string_lossy(),
    }))
}

#[tauri::command]
pub async fn models_list(app: AppHandle) -> Result<Vec<Model>, String> { Ok(list_in(&root(&app)?)) }

#[tauri::command]
pub async fn models_download(app: AppHandle, downloads: State<'_, Downloads>, spec: Spec, on_progress: Channel<Progress>) -> Result<Model, String> {
    if spec.parts.is_empty() || spec.parts.len() > 64 { return Err("no files to download".into()); }
    if let Some(bad) = spec.parts.iter().find(|p| !url_ok(&p.url)) { return Err(format!("not a Hugging Face model file: {}", bad.url)); }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let mut d = downloads.0.lock().map_err(|e| e.to_string())?;
        if d.contains_key(&spec.id) { return Err("already downloading".into()); }
        d.insert(spec.id.clone(), stop.clone());
    }
    let res = download(&app, &spec, &stop, &on_progress).await;
    if let Ok(mut d) = downloads.0.lock() { d.remove(&spec.id); }
    res
}

async fn download(app: &AppHandle, spec: &Spec, stop: &AtomicBool, progress: &Channel<Progress>) -> Result<Model, String> {
    let dir = root(app)?.join(folder_of(&spec.id));
    tokio::fs::create_dir_all(&dir).await.map_err(|e| e.to_string())?;
    let client = reqwest::Client::builder()
        .user_agent(concat!("Vexyline-Desktop/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        .build().map_err(|e| e.to_string())?;
    let total: u64 = spec.parts.iter().map(|p| p.size).sum();
    let mut before = 0u64;
    let mut first = None;
    for part in &spec.parts {
        let dest = dir.join(file_name_of(&part.path));
        if first.is_none() { first = Some(dest.clone()); }
        let size = fetch_part(&client, part, &dest, stop, |done| { let _ = progress.send(Progress { done: before + done, total }); }).await?;
        before += size;
    }
    let path = first.ok_or("no file")?;
    let m = Model {
        id: spec.id.clone(), name: spec.name.clone(), repo: spec.repo.clone(), quant: spec.quant.clone(), size: before,
        path: path.to_string_lossy().to_string(), external: false, license: spec.license.clone(), added_at: now(), complete: true, arch: architecture(&path),
    };
    tokio::fs::write(dir.join("meta.json"), serde_json::to_vec_pretty(&m).map_err(|e| e.to_string())?).await.map_err(|e| e.to_string())?;
    Ok(m)
}

/// One part: resumed from its `.part` file, checked, then put in place. → its size.
async fn fetch_part(client: &reqwest::Client, part: &Part, dest: &Path, stop: &AtomicBool, on: impl Fn(u64)) -> Result<u64, String> {
    if let Ok(md) = tokio::fs::metadata(dest).await {
        if part.size == 0 || md.len() == part.size { on(md.len()); return Ok(md.len()); }
    }
    let tmp = dest.with_extension("gguf.part");
    let mut hasher = Sha256::new();
    let mut have = 0u64;
    // What is already there counts — and goes into the hash.
    if let Ok(mut f) = tokio::fs::File::open(&tmp).await {
        let mut buf = vec![0u8; 1 << 20];
        loop {
            let n = f.read(&mut buf).await.map_err(|e| e.to_string())?;
            if n == 0 { break; }
            hasher.update(&buf[..n]);
            have += n as u64;
        }
    }
    if part.size > 0 && have > part.size { have = 0; hasher = Sha256::new(); let _ = tokio::fs::remove_file(&tmp).await; }
    let mut req = client.get(&part.url);
    if have > 0 { req = req.header(reqwest::header::RANGE, format!("bytes={have}-")); }
    let res = req.send().await.map_err(|e| format!("Hugging Face could not be reached ({e})"))?;
    let status = res.status();
    if status.as_u16() == 401 || status.as_u16() == 403 { return Err("Hugging Face refused this file (it may need an account and accepted terms)".into()); }
    if !status.is_success() { return Err(format!("Hugging Face answered {status}")); }
    // Asked to resume but the whole file came: start over.
    if have > 0 && status.as_u16() != 206 { have = 0; hasher = Sha256::new(); }
    let mut file = tokio::fs::OpenOptions::new().create(true).write(true).append(have > 0).truncate(have == 0).open(&tmp).await.map_err(|e| e.to_string())?;
    let mut stream = res.bytes_stream();
    let mut last = Instant::now();
    let mut done = have;
    on(done);
    while let Some(chunk) = stream.next().await {
        if stop.load(Ordering::Relaxed) { file.flush().await.ok(); return Err("cancelled".into()); }
        let chunk = chunk.map_err(|e| format!("the download was interrupted ({e}) — it resumes where it stopped"))?;
        hasher.update(&chunk);
        file.write_all(&chunk).await.map_err(|e| format!("could not write the file ({e}) — is the disk full?"))?;
        done += chunk.len() as u64;
        if last.elapsed() > Duration::from_millis(250) { on(done); last = Instant::now(); }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);
    if part.size > 0 && done != part.size { return Err(format!("the file arrived incomplete ({done} of {} bytes) — try again", part.size)); }
    if let Some(want) = part.sha256.as_deref().filter(|s| s.len() == 64) {
        let got = hex::encode(hasher.finalize());
        if !got.eq_ignore_ascii_case(want) {
            let _ = tokio::fs::remove_file(&tmp).await;
            return Err("the file is not the one Hugging Face lists (its SHA-256 differs) — it was deleted".into());
        }
    }
    tokio::fs::rename(&tmp, dest).await.map_err(|e| e.to_string())?;
    on(done);
    Ok(done)
}

#[tauri::command]
pub async fn models_cancel(downloads: State<'_, Downloads>, id: String) -> Result<(), String> {
    if let Some(s) = downloads.0.lock().map_err(|e| e.to_string())?.get(&id) { s.store(true, Ordering::Relaxed); }
    Ok(())
}

#[tauri::command]
pub async fn models_remove(app: AppHandle, engine: State<'_, crate::engine::Engine>, id: String) -> Result<(), String> {
    if engine.running_id().as_deref() == Some(id.as_str()) { engine.stop().await; }
    let dir = root(&app)?.join(folder_of(&id));
    if !dir.starts_with(root(&app)?) { return Err("not a model folder".into()); }
    // An added file stays where it is: only its record goes.
    tokio::fs::remove_dir_all(&dir).await.or_else(|e| if e.kind() == std::io::ErrorKind::NotFound { Ok(()) } else { Err(e.to_string()) })
}

#[tauri::command]
pub async fn models_import(app: AppHandle) -> Result<Option<Model>, String> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().add_filter("GGUF model", &["gguf"]).set_title("Add a .gguf model").pick_file(move |f| { let _ = tx.send(f); });
    let Some(picked) = rx.await.map_err(|e| e.to_string())? else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let m = imported(&root(&app)?, &path)?;
    Ok(Some(m))
}

/// A .gguf file added from where it is. Pure but for the disk — tested.
pub fn imported(root: &Path, path: &Path) -> Result<Model, String> {
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).ok_or("no file")?;
    if !name.to_ascii_lowercase().ends_with(".gguf") { return Err("that is not a .gguf file".into()); }
    let md = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let id = format!("file/{}", path.to_string_lossy());
    let dir = root.join(folder_of(&id));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let m = Model {
        id, name: name.clone(), repo: None, quant: quant_of(&name), size: md.len(), path: path.to_string_lossy().to_string(),
        external: true, license: None, added_at: now(), complete: true, arch: architecture(path),
    };
    std::fs::write(dir.join("meta.json"), serde_json::to_vec_pretty(&m).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(m)
}

/// "Qwen3-4B-Q4_K_M.gguf" → "Q4_K_M" (the app's quant.js reads names the same way). Pure — tested.
pub fn quant_of(name: &str) -> Option<String> {
    let stem = name.trim_end_matches(".gguf").trim_end_matches(".GGUF");
    stem.split(['-', '.']).rev().find_map(|w| {
        let u = w.to_ascii_uppercase();
        let ok = ["F16", "BF16", "F32"].contains(&u.as_str())
            || ((u.starts_with('Q') || u.starts_with("IQ")) && u.chars().nth(if u.starts_with("IQ") { 2 } else { 1 }).is_some_and(|c| c.is_ascii_digit()));
        ok.then_some(u)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_hugging_face_gguf_files() {
        assert!(url_ok("https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf?download=true"));
        assert!(url_ok("https://huggingface.co/a/b/resolve/main/sub/x-00001-of-00002.gguf"));
        assert!(!url_ok("https://evil.example/a/b/resolve/main/x.gguf"));
        assert!(!url_ok("https://huggingface.co.evil.example/a/b/resolve/main/x.gguf"));
        assert!(!url_ok("https://huggingface.co/a/b/resolve/main/../../x.gguf"));
        assert!(!url_ok("https://huggingface.co/a/b/resolve/main/x.exe"));
        assert!(!url_ok("https://huggingface.co/a/b/blob/main/x.gguf"), "the page, not the file");
    }

    #[test]
    fn safe_names() {
        assert_eq!(folder_of("unsloth/Qwen3-4B-GGUF/Qwen3-4B-Q4_K_M.gguf"), "unsloth_Qwen3-4B-GGUF_Qwen3-4B-Q4_K_M.gguf");
        assert_eq!(folder_of("../../etc"), "_.._etc");
        assert!(!folder_of("file//home/x/../y.gguf").contains('/'));
        assert_eq!(file_name_of("sub/dir/m-Q8_0.gguf"), "m-Q8_0.gguf");
        assert_eq!(file_name_of("..\\x.gguf"), "_x.gguf");
        assert_eq!(quant_of("Qwen3-4B-Q4_K_M.gguf").as_deref(), Some("Q4_K_M"));
        assert_eq!(quant_of("llama-3.2-1b-instruct-q8_0.gguf").as_deref(), Some("Q8_0"));
        assert_eq!(quant_of("model-IQ4_XS.gguf").as_deref(), Some("IQ4_XS"));
        assert_eq!(quant_of("model.gguf"), None);
    }

    #[test]
    fn a_file_added_is_used_where_it_is_and_listed() {
        let d = std::env::temp_dir().join(format!("vx-models-{}", std::process::id()));
        let root = d.join("models");
        let f = d.join("My-Model-Q5_K_M.gguf");
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(&f, b"GGUF....").unwrap();
        let m = imported(&root, &f).unwrap();
        assert!(m.external && m.path == f.to_string_lossy() && m.quant.as_deref() == Some("Q5_K_M"));
        assert_eq!(list_in(&root), vec![m.clone()]);
        assert!(imported(&root, &d.join("x.txt")).is_err());
        std::fs::remove_file(&f).unwrap();
        assert!(list_in(&root).is_empty(), "a file gone from its place is not listed");
        let _ = std::fs::remove_dir_all(&d);
    }

    /// Round 137 — "No se pudo cargar Qwen3-ASR…: unknown model architecture 'qwen3_asr'": the header
    /// says what a model is, so a speech model is shown as one and never handed to llama.cpp's server.
    #[test]
    fn the_header_tells_a_speech_model_from_a_chat_model() {
        fn gguf(kvs: &[(&str, u32, Vec<u8>)]) -> Vec<u8> {
            let mut b = b"GGUF".to_vec();
            b.extend(3u32.to_le_bytes()); b.extend(0u64.to_le_bytes()); b.extend((kvs.len() as u64).to_le_bytes());
            for (k, t, v) in kvs { b.extend((k.len() as u64).to_le_bytes()); b.extend(k.as_bytes()); b.extend(t.to_le_bytes()); b.extend(v); }
            b
        }
        let s = |x: &str| { let mut v = (x.len() as u64).to_le_bytes().to_vec(); v.extend(x.as_bytes()); v };
        // An array and numbers before it, as real files have.
        let mut arr = 8u32.to_le_bytes().to_vec(); arr.extend(2u64.to_le_bytes()); arr.extend(s("a")); arr.extend(s("bc"));
        let asr = gguf(&[("general.type", 8, s("model")), ("x.list", 9, arr), ("x.n", 4, 7u32.to_le_bytes().to_vec()), ("general.architecture", 8, s("qwen3_asr"))]);
        assert_eq!(arch_in(&asr).as_deref(), Some("qwen3_asr"));
        assert_eq!(not_chat("qwen3_asr"), Some("speech"));
        assert_eq!(not_chat("whisper"), Some("speech"));
        assert_eq!(not_chat("clip"), Some("picture"));
        assert_eq!(not_chat("nomic-bert"), Some("embedding"));
        for chat in ["qwen3", "qwen3moe", "llama", "gemma3", "phi3", "deepseek2", "mistral3", "gpt-oss", "glm4moe"] { assert_eq!(not_chat(chat), None, "{chat}"); }
        // Damaged or hostile headers: nothing, no panic, no huge allocation.
        assert_eq!(arch_in(b"GGUF"), None);
        assert_eq!(arch_in(&asr[..asr.len() - 3]), None);
        let mut huge = b"GGUF".to_vec(); huge.extend(3u32.to_le_bytes()); huge.extend(0u64.to_le_bytes()); huge.extend(1u64.to_le_bytes()); huge.extend(u64::MAX.to_le_bytes());
        assert_eq!(arch_in(&huge), None);
        assert_eq!(arch_in(b"NOPE...................."), None);
        let dir = std::env::temp_dir().join(format!("vx-arch-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let f = dir.join("m.gguf"); std::fs::write(&f, &asr).unwrap();
        assert_eq!(architecture(&f).as_deref(), Some("qwen3_asr"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}