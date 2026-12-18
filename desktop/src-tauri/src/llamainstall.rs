//! llama.cpp WHERE THE APP RUNS (round 128). "We only need to run Vexyline and the models should work
//! right there, out of the box": an app built without `npm run llama` (or with it failing — GitHub's
//! API limit, an unlisted machine) had no llama-server, and local models said "not found".
//!
//! Now, when none is found, the app gets llama.cpp's own release build for THIS computer — the same
//! pinned version as the bundled one (desktop/llama-version.txt) — into its data folder:
//!   Linux x64/arm64 and Windows: the Vulkan build (NVIDIA, AMD, Intel GPUs; its CPU backends, the best
//!   for this processor, when there is no Vulkan driver); Apple silicon: the Metal build. Intel Macs have
//!   no release build: llama.cpp from Homebrew (`brew install llama.cpp`) is used from the PATH.
//! Only from github.com/ggml-org/llama.cpp's release of that version, over HTTPS; checked against the
//! SHA-256 GitHub lists for the file when its list can be read. Unpacked with the system's `tar` (Windows
//! 10+, macOS and Linux all have one; Windows' also opens .zip), and only llama-server and its libraries
//! are kept.

use crate::models::Progress;
use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use tauri::{ipc::Channel, AppHandle, Manager};
use tokio::io::AsyncWriteExt;

/// The llama.cpp version — the one `npm run llama` bundles, from the same file.
pub const TAG: &str = include_str!("../../llama-version.txt");
pub fn tag() -> &'static str { TAG.trim() }

const REPO: &str = "https://github.com/ggml-org/llama.cpp/releases/download";
const API: &str = "https://api.github.com/repos/ggml-org/llama.cpp/releases/tags";

/// Where the app keeps the llama.cpp it got for itself.
pub fn dir(app: &AppHandle) -> Option<PathBuf> { app.path().app_data_dir().ok().map(|d| d.join("llama").join(tag())) }

/// The release files that fit this computer, best first (GPU build, then the CPU one). Pure — tested.
pub fn candidates(tag: &str, os: &str, arch: &str) -> Vec<String> {
    let a = match arch { "aarch64" | "arm64" => "arm64", _ => "x64" };
    let stems: Vec<String> = match os {
        "linux" => vec![format!("ubuntu-vulkan-{a}"), format!("ubuntu-{a}")],
        "windows" => vec![format!("win-vulkan-{a}"), format!("win-cpu-{a}")],
        "macos" if a == "arm64" => vec!["macos-arm64".into()],
        _ => vec![],
    };
    stems.iter().flat_map(|s| {
        let zip = format!("llama-{tag}-bin-{s}.zip");
        let tgz = format!("llama-{tag}-bin-{s}.tar.gz");
        if os == "windows" { vec![zip, tgz] } else { vec![tgz, zip] }
    }).collect()
}

/// What is kept: llama-server and the shared libraries it loads (and the licence). Pure — tested.
pub fn needed(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    // Other tools' own libraries (libllama-cli-impl.so, …) and the RPC backend are not used here.
    if (n.contains("-impl.") && !n.contains("server-impl.")) || n.contains("ggml-rpc.") { return false; }
    n == crate::engine::EXE || n.ends_with(".dll") || n.ends_with(".dylib") || n.starts_with("license")
        || n.ends_with(".so") || n.contains(".so.")
}

/// The asset names and their SHA-256 from GitHub's list of the release (None: it could not be read —
/// its hourly limit for addresses without an account, say).
async fn listed(client: &reqwest::Client) -> Option<Vec<(String, Option<String>)>> {
    let r = client.get(format!("{API}/{}", tag())).header("accept", "application/vnd.github+json").send().await.ok()?;
    if !r.status().is_success() { return None; }
    let j: serde_json::Value = r.json().await.ok()?;
    Some(j["assets"].as_array()?.iter().filter_map(|a| Some((a["name"].as_str()?.to_string(),
        a["digest"].as_str().map(|d| d.trim_start_matches("sha256:").to_string())))).collect())
}

/// The one at a time: two installs never write the same folder.
static BUSY: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Get llama.cpp for this computer (or say why not). → the path of its llama-server.
pub async fn install(app: &AppHandle, progress: Option<&Channel<Progress>>) -> Result<PathBuf, String> {
    let _one = BUSY.lock().await;
    if let Some(found) = crate::engine::find_server(app) { return Ok(found); }
    let target = dir(app).ok_or("no data folder for the app")?;
    let names = candidates(tag(), std::env::consts::OS, std::env::consts::ARCH);
    if names.is_empty() {
        return Err(if cfg!(target_os = "macos") {
            "llama.cpp has no ready build for Intel Macs: install it with Homebrew (brew install llama.cpp) and open Vexyline again".into()
        } else { format!("llama.cpp has no ready build for {} {}: install llama.cpp (llama-server) yourself", std::env::consts::OS, std::env::consts::ARCH) });
    }
    let client = reqwest::Client::builder()
        .user_agent(concat!("Vexyline-Desktop/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
    // GitHub's list: which of them exist, and their SHA-256. Without it, each name is tried in turn.
    let list = tokio::time::timeout(Duration::from_secs(20), listed(&client)).await.ok().flatten();
    let order: Vec<(String, Option<String>)> = match &list {
        Some(l) => names.iter().filter_map(|n| l.iter().find(|(x, _)| x == n).cloned()).collect(),
        None => names.iter().map(|n| (n.clone(), None)).collect(),
    };
    if order.is_empty() { return Err(format!("llama.cpp {} has no build for this computer", tag())); }
    let parent = target.parent().ok_or("no folder")?.to_path_buf();
    tokio::fs::create_dir_all(&parent).await.map_err(|e| e.to_string())?;
    let mut last_err = String::new();
    for (name, digest) in order {
        let res = match client.get(format!("{REPO}/{}/{name}", tag())).send().await {
            Ok(r) if r.status().is_success() => r,
            Ok(r) => { last_err = format!("GitHub answered {} for {name}", r.status()); continue; }
            Err(e) => { last_err = format!("GitHub could not be reached ({e})"); continue; }
        };
        let total = res.content_length().unwrap_or(0);
        let file = parent.join(&name);
        let mut out = tokio::fs::File::create(&file).await.map_err(|e| e.to_string())?;
        let mut hasher = Sha256::new();
        let mut done = 0u64;
        let mut last = Instant::now();
        let mut stream = res.bytes_stream();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|e| format!("the download was interrupted ({e}) — try again"))?;
            hasher.update(&chunk);
            out.write_all(&chunk).await.map_err(|e| format!("could not write ({e}) — is the disk full?"))?;
            done += chunk.len() as u64;
            if last.elapsed() > Duration::from_millis(250) { if let Some(p) = progress { let _ = p.send(Progress { done, total }); } last = Instant::now(); }
        }
        out.flush().await.map_err(|e| e.to_string())?;
        drop(out);
        if let Some(want) = digest.filter(|d| !d.is_empty()) {
            let got = hex::encode(hasher.finalize());
            if got != want {
                let _ = tokio::fs::remove_file(&file).await;
                return Err(format!("{name} did not match GitHub's SHA-256 — not used"));
            }
        }
        let r = unpack(&file, &target).await;
        let _ = tokio::fs::remove_file(&file).await;
        r?;
        return crate::engine::find_server(app).ok_or_else(|| "llama-server was not in the download".to_string());
    }
    Err(last_err)
}

/// The archive → only llama-server and its libraries, in `target` (written beside it first, then
/// renamed, so a half-unpacked folder is never taken for an engine).
async fn unpack(archive: &Path, target: &Path) -> Result<(), String> {
    let work = target.with_extension("unpacking");
    let _ = tokio::fs::remove_dir_all(&work).await;
    tokio::fs::create_dir_all(&work).await.map_err(|e| e.to_string())?;
    let zip = archive.extension().is_some_and(|e| e == "zip");
    let mut cmd = if zip && cfg!(target_os = "linux") { let mut c = tokio::process::Command::new("unzip"); c.arg("-q").arg(archive).arg("-d").arg(&work); c }
        else { let mut c = tokio::process::Command::new("tar"); c.arg("-xf").arg(archive).arg("-C").arg(&work); c };
    #[cfg(windows)] { cmd.creation_flags(0x0800_0000); }   // no console window
    let st = cmd.status().await.map_err(|e| format!("could not unpack ({e})"))?;
    if !st.success() { return Err("could not unpack the llama.cpp download".into()); }
    let server = find_in(&work).ok_or("llama-server was not in the download")?;
    let from = server.parent().ok_or("no folder")?.to_path_buf();
    let keep = target.with_extension("new");
    let _ = tokio::fs::remove_dir_all(&keep).await;
    tokio::fs::create_dir_all(&keep).await.map_err(|e| e.to_string())?;
    for e in std::fs::read_dir(&from).map_err(|e| e.to_string())?.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        let p = e.path();
        if !needed(&name) { continue; }
        // Links (libX.so → libX.so.1) are copied as the file they point to.
        if let Ok(md) = std::fs::metadata(&p) { if md.is_file() { std::fs::copy(&p, keep.join(&name)).map_err(|e| e.to_string())?; } }
    }
    #[cfg(unix)] {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(keep.join(crate::engine::EXE), std::fs::Permissions::from_mode(0o755));
    }
    let _ = tokio::fs::remove_dir_all(&work).await;
    let _ = tokio::fs::remove_dir_all(target).await;
    tokio::fs::rename(&keep, target).await.map_err(|e| e.to_string())?;
    Ok(())
}

fn find_in(dir: &Path) -> Option<PathBuf> {
    for e in std::fs::read_dir(dir).ok()?.flatten() {
        let p = e.path();
        if p.is_dir() { if let Some(f) = find_in(&p) { return Some(f); } }
        else if p.file_name().is_some_and(|n| n == crate::engine::EXE) { return Some(p); }
    }
    None
}

#[tauri::command]
pub async fn engine_install(app: AppHandle, on_progress: Channel<Progress>) -> Result<String, String> {
    install(&app, Some(&on_progress)).await.map(|p| p.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_build_for_each_computer() {
        assert_eq!(candidates("b1", "linux", "x86_64"), ["llama-b1-bin-ubuntu-vulkan-x64.tar.gz", "llama-b1-bin-ubuntu-vulkan-x64.zip", "llama-b1-bin-ubuntu-x64.tar.gz", "llama-b1-bin-ubuntu-x64.zip"]);
        assert_eq!(candidates("b1", "linux", "aarch64")[0], "llama-b1-bin-ubuntu-vulkan-arm64.tar.gz");
        assert_eq!(candidates("b1", "windows", "x86_64")[..2], ["llama-b1-bin-win-vulkan-x64.zip", "llama-b1-bin-win-vulkan-x64.tar.gz"]);
        assert_eq!(candidates("b1", "windows", "x86_64")[2], "llama-b1-bin-win-cpu-x64.zip");
        assert_eq!(candidates("b1", "macos", "aarch64")[0], "llama-b1-bin-macos-arm64.tar.gz");
        assert!(candidates("b1", "macos", "x86_64").is_empty(), "Intel Macs: Homebrew");
        assert!(tag().starts_with('b') && !tag().contains('\n'), "the pinned version: {}", tag());
    }

    #[test]
    fn only_the_server_and_its_libraries() {
        for keep in [crate::engine::EXE, "libllama.so.1", "libggml-vulkan.so", "ggml-cpu-haswell.dll", "libggml-metal.dylib", "LICENSE-curl", "libllama-server-impl.so", "llama-server-impl.dll"] { assert!(needed(keep), "{keep}"); }
        for drop in ["llama-cli", "llama-quantize", "README.md", "convert_hf_to_gguf.py", "libllama-cli-impl.so", "libllama-bench-impl.so", "libggml-rpc.so"] { assert!(!needed(drop), "{drop}"); }
    }
}
