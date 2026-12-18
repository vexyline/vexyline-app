//! THE MODEL ENGINE (round 117): llama.cpp's `llama-server` for the model in use — on 127.0.0.1 only,
//! a port of its own and a new random key each start (another program or a web page on this computer
//! cannot use it), stopped with the app. One model at a time.
//!
//! Which llama-server: VEXYLINE_LLAMA_SERVER, else the one shipped with the app (resources/llama/),
//! else the one the app got for itself (round 128 — llamainstall.rs, in its data folder), else
//! `llama-server` on the PATH (on Arch Linux: the `llama.cpp` package). None of them: the app gets it.
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncBufReadExt, BufReader};

pub const EXE: &str = if cfg!(windows) { "llama-server.exe" } else { "llama-server" };
const LOG_LINES: usize = 200;

struct Running { id: String, port: u16, key: String, ctx: u32, on: RunsOn, child: tokio::process::Child, log: Arc<Mutex<VecDeque<String>>> }

#[derive(Default)]
pub struct Engine(tokio::sync::Mutex<Option<Running>>, Mutex<Option<String>>);

/// What the app needs to talk to the engine. `ctx`: the context it really got (llama.cpp caps what
/// is asked at the model's own length) — the app fits its prompt to it.
/// `on`: where it runs (the GPU, or the CPU and why).
#[derive(Serialize, Clone)]
pub struct Handle { pub id: String, pub port: u16, pub key: String, pub alias: String, pub ctx: u32, pub on: RunsOn }

/// Where the model runs (round 118 — the GPU by default). Read from llama.cpp's own log.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct RunsOn {
    /// Layers on a GPU (Metal, Vulkan, CUDA …).
    pub gpu: bool,
    /// The GPU's name as llama.cpp gives it ("NVIDIA GeForce RTX 3060", "Apple M2").
    pub device: Option<String>,
    /// "33/33": layers on the GPU of all.
    pub layers: Option<String>,
    /// Set when the GPU was tried and the model runs on the CPU instead.
    pub fallback: Option<String>,
}

/// How to run: `Auto` — llama.cpp's own choice: every GPU it can use, as many layers as fit
/// (`-ngl auto`, `--fit on`), the CPU for the rest; `Cpu` — no GPU at all.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Mode { Auto, Cpu, Layers(i32) }

impl Engine {
    pub fn running_id(&self) -> Option<String> { self.1.lock().ok().and_then(|g| g.clone()) }
    pub async fn stop(&self) {
        let mut g = self.0.lock().await;
        if let Some(mut r) = g.take() { let _ = r.child.kill().await; }
        if let Ok(mut n) = self.1.lock() { *n = None; }
    }
}

/// Where llama-server is (None: nowhere).
pub fn find_server(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(p) = std::env::var("VEXYLINE_LLAMA_SERVER") { let p = PathBuf::from(p); if p.is_file() { return Some(p); } }
    if let Ok(dir) = app.path().resource_dir() {
        let p = dir.join("llama").join(EXE);
        if p.is_file() { return Some(p); }
    }
    if let Some(dir) = crate::llamainstall::dir(app) {
        let p = dir.join(EXE);
        if p.is_file() { return Some(p); }
    }
    on_path(EXE)
}

/// A program on the PATH. Pure but for the disk — tested.
pub fn on_path(exe: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).map(|d| d.join(exe)).find(|p| p.is_file())
}

/// llama-server's arguments. Pure — tested.
pub fn args(model: &str, port: u16, key: &str, ctx: u32, mode: Mode, threads: usize) -> Vec<String> {
    let mut a: Vec<String> = vec![
        "-m".into(), model.into(), "--host".into(), "127.0.0.1".into(), "--port".into(), port.to_string(),
        "--api-key".into(), key.into(), "-c".into(), ctx.to_string(),
        "--jinja".into(), "--alias".into(), "local".into(), "--no-webui".into(),
        // Round 118: the lines that say which device holds the model ("using device …", "offloaded
        // 33/33 layers to GPU") are only written from this level on.
        "-lv".into(), "4".into(),
    ];
    match mode {
        // Round 118: no -ngl — llama.cpp puts as many layers on the GPU as its memory holds (a fixed 99
        // made a big model fail on a small GPU instead of sharing it with the CPU).
        Mode::Auto => {}
        Mode::Cpu => { a.extend(["--device".into(), "none".into(), "-ngl".into(), "0".into()]); }
        Mode::Layers(n) => { a.extend(["-ngl".into(), n.max(0).to_string()]); }
    }
    if threads > 0 { a.push("-t".into()); a.push(threads.to_string()); }
    a
}

/// "Vulkan0 (llvmpipe (LLVM 20.1.2, 256 bits)) (unknown id) - …" → "llvmpipe (LLVM 20.1.2, 256 bits)":
/// the first parenthesis after the device id, nested ones kept.
fn paren_after_id(rest: &str) -> Option<String> {
    let start = rest.find(" (")? + 2;
    let mut depth = 1;
    for (i, ch) in rest[start..].char_indices() {
        match ch { '(' => depth += 1, ')' => { depth -= 1; if depth == 0 { return Some(rest[start..start + i].to_string()); } } _ => {} }
    }
    None
}

/// Where llama.cpp put the model, from its log. Pure — tested with real lines.
///   "llama_model_load_from_file_impl: using device Vulkan0 (NVIDIA GeForce RTX 3060) (0000:01:00.0) - 11811 MiB free"
///   "load_tensors: offloaded 33/33 layers to GPU"
pub fn runs_on(lines: &[String]) -> RunsOn {
    let mut on = RunsOn::default();
    for l in lines {
        if let Some(i) = l.find("using device ") {
            let rest = &l[i + 13..];
            if on.device.is_none() { on.device = paren_after_id(rest).or_else(|| rest.split_whitespace().next().map(str::to_string)); }
        }
        if let Some(i) = l.find("offloaded ") {
            if let Some(n) = l[i + 10..].split_whitespace().next() {
                if n.contains('/') && l.contains("layers to GPU") { on.layers = Some(n.to_string()); }
            }
        }
    }
    let on_gpu = on.layers.as_deref().and_then(|x| x.split('/').next()).and_then(|n| n.parse::<u32>().ok()).unwrap_or(0);
    on.gpu = on_gpu > 0 && on.device.is_some();
    if !on.gpu { on.device = None; }
    on
}

/// A key nobody else knows (64 hex). → also the proof the app started this engine.
fn new_key() -> String { use rand::RngCore; let mut b = [0u8; 32]; rand::thread_rng().fill_bytes(&mut b); hex::encode(b) }

fn free_port() -> Result<u16, String> {
    std::net::TcpListener::bind("127.0.0.1:0").and_then(|l| l.local_addr()).map(|a| a.port()).map_err(|e| e.to_string())
}

/// `gpu`: "auto" (the default — the GPU when there is one) or "cpu"; `gpu_layers`: a fixed number.
#[tauri::command]
pub async fn engine_start(app: AppHandle, engine: State<'_, Engine>, id: String, ctx: Option<u32>, gpu_layers: Option<i32>, gpu: Option<String>) -> Result<Handle, String> {
    let mut g = engine.0.lock().await;
    if let Some(r) = g.as_mut() {
        if r.id == id && matches!(r.child.try_wait(), Ok(None)) && health(r.port, &r.key).await {
            return Ok(Handle { id: r.id.clone(), port: r.port, key: r.key.clone(), alias: "local".into(), ctx: r.ctx, on: r.on.clone() });
        }
    }
    if let Some(mut r) = g.take() { let _ = r.child.kill().await; }
    let model = crate::models::find(&app, &id)?;
    // Round 137: a speech or picture model is not started as a chat model — llama.cpp would only
    // stop with "unknown model architecture"; the app says what it is instead.
    if let Some(kind) = model.arch.as_deref().and_then(|a| crate::models::not_chat(a).map(|k| (k, a))) {
        return Err(format!("not_chat:{}:{}", kind.0, kind.1));
    }
    // Round 128: none here — the app gets llama.cpp for this computer first (the app shows the download).
    let exe = match find_server(&app) { Some(p) => p, None => crate::llamainstall::install(&app, None).await? };
    let ctx = ctx.unwrap_or(8192).clamp(512, 131072);
    let mode = match (gpu.as_deref(), gpu_layers) {
        (Some("cpu"), _) => Mode::Cpu,
        (_, Some(n)) => Mode::Layers(n),
        _ => Mode::Auto,
    };
    // The GPU first; when llama.cpp cannot start with it (an old or broken driver), the CPU — the
    // model still answers, and the app says why it is slower.
    let mut r = match spawn(&app, &exe, &model.path, ctx, mode).await {
        Ok(r) => r,
        Err(first) if mode != Mode::Cpu => {
            let mut r = spawn(&app, &exe, &model.path, ctx, Mode::Cpu).await.map_err(|_| first.clone())?;
            r.on.fallback = Some(first);
            r
        }
        Err(e) => return Err(e),
    };
    r.id = id.clone();
    let h = Handle { id, port: r.port, key: r.key.clone(), alias: "local".into(), ctx: r.ctx, on: r.on.clone() };
    if let Ok(mut n) = engine.1.lock() { *n = Some(h.id.clone()); }
    *g = Some(r);
    Ok(h)
}

/// The GPUs llama.cpp can use here (`llama-server --list-devices`), once per run of the app.
pub async fn gpus(exe: &std::path::Path) -> Vec<serde_json::Value> {
    static SEEN: tokio::sync::OnceCell<Vec<serde_json::Value>> = tokio::sync::OnceCell::const_new();
    SEEN.get_or_init(|| async {
        let mut cmd = tokio::process::Command::new(exe);
        cmd.arg("--list-devices").stdin(std::process::Stdio::null()).kill_on_drop(true);
        if let Some(dir) = exe.parent() {
            #[cfg(target_os = "linux")]
            cmd.env("LD_LIBRARY_PATH", join_path(dir, std::env::var_os("LD_LIBRARY_PATH")));
            #[cfg(target_os = "macos")]
            cmd.env("DYLD_LIBRARY_PATH", join_path(dir, std::env::var_os("DYLD_LIBRARY_PATH")));
            let _ = dir;
        }
        #[cfg(windows)]
        { cmd.creation_flags(0x0800_0000); }
        match tokio::time::timeout(Duration::from_secs(20), cmd.output()).await {
            Ok(Ok(o)) => devices(&format!("{}\n{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr))),
            _ => vec![],
        }
    }).await.clone()
}

/// `--list-devices`' answer → [{ id, name, mib }]. Pure — tested.
///   "Available devices:\n  Vulkan0: NVIDIA GeForce RTX 3060 (12288 MiB, 11811 MiB free)"
pub fn devices(text: &str) -> Vec<serde_json::Value> {
    let mut out = vec![];
    let mut started = false;
    for l in text.lines() {
        if l.trim_start().starts_with("Available devices") { started = true; continue; }
        if !started { continue; }
        let t = l.trim();
        let Some((id, rest)) = t.split_once(": ") else { continue };
        if id.contains(' ') || id.is_empty() { continue; }
        let (name, mib) = match rest.rfind(" (") {
            Some(i) => (rest[..i].trim(), rest[i + 2..].split_whitespace().next().and_then(|n| n.parse::<u64>().ok())),
            None => (rest.trim(), None),
        };
        out.push(serde_json::json!({ "id": id, "name": name, "mib": mib }));
    }
    out
}

/// One llama-server, started and loaded (or why not).
async fn spawn(app: &AppHandle, exe: &std::path::Path, model: &str, ctx: u32, mode: Mode) -> Result<Running, String> {
    let port = free_port()?;
    let key = new_key();
    let threads = std::thread::available_parallelism().map(|n| n.get().saturating_sub(1).max(1)).unwrap_or(4);
    let mut cmd = tokio::process::Command::new(exe);
    // The CPU run is clean: llama.cpp's own LLAMA_ARG_* settings from the environment (a device to
    // use, layers …) stay with the GPU run — one that names a missing GPU made the fallback fail too.
    if mode == Mode::Cpu {
        for (k, _) in std::env::vars_os() {
            if k.to_string_lossy().starts_with("LLAMA_ARG_") { cmd.env_remove(&k); }
        }
    }
    cmd.args(args(model, port, &key, ctx, mode, threads))
        .stdin(std::process::Stdio::null()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped())
        .kill_on_drop(true);
    // Its libraries — and its GPU and CPU backends, which it loads by itself — are beside it.
    if let Some(dir) = exe.parent() {
        #[cfg(target_os = "linux")]
        cmd.env("LD_LIBRARY_PATH", join_path(dir, std::env::var_os("LD_LIBRARY_PATH")));
        #[cfg(target_os = "macos")]
        cmd.env("DYLD_LIBRARY_PATH", join_path(dir, std::env::var_os("DYLD_LIBRARY_PATH")));
        let _ = dir;
    }
    #[cfg(windows)]
    { cmd.creation_flags(0x0800_0000); }   // CREATE_NO_WINDOW: no console window
    // It dies with the app, even when the app is killed (round 117 — the e2e test found it outliving
    // a killed app): Linux tells the child when its parent is gone.
    #[cfg(target_os = "linux")]
    unsafe { cmd.pre_exec(|| { libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL); Ok(()) }); }
    let mut child = cmd.spawn().map_err(|e| format!("llama.cpp could not be started ({e})"))?;
    #[cfg(windows)]
    windows_job::bind(&child);
    // Every system: its number is kept, so the next start ends one left behind (macOS has no
    // parent-death signal).
    remember_pid(app, child.id(), &key);
    let log = Arc::new(Mutex::new(VecDeque::new()));
    for out in [child.stdout.take().map(|s| Box::new(s) as Box<dyn tokio::io::AsyncRead + Unpin + Send>), child.stderr.take().map(|s| Box::new(s) as Box<dyn tokio::io::AsyncRead + Unpin + Send>)].into_iter().flatten() {
        let log = log.clone();
        tokio::spawn(async move {
            let mut lines = BufReader::new(out).lines();
            while let Ok(Some(l)) = lines.next_line().await {
                if let Ok(mut q) = log.lock() { if q.len() >= LOG_LINES { q.pop_front(); } q.push_back(l); }
            }
        });
    }
    // Ready when /health answers 200 (the model is loaded) — or it ended, with why.
    let started = Instant::now();
    loop {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!("llama.cpp stopped ({status}): {}", tail(&log, 6)));
        }
        if health(port, &key).await { break; }
        if started.elapsed() > Duration::from_secs(300) {
            let _ = child.kill().await;
            return Err(format!("the model did not load within 5 minutes: {}", tail(&log, 6)));
        }
        tokio::time::sleep(Duration::from_millis(300)).await;
    }
    let got = served_ctx(port, &key).await.unwrap_or(ctx);
    let on = runs_on(&log.lock().map(|q| q.iter().cloned().collect::<Vec<_>>()).unwrap_or_default());
    Ok(Running { id: String::new(), port, key, ctx: got, on, child, log })
}

fn pid_file(app: &AppHandle) -> Option<PathBuf> { app.path().app_data_dir().ok().map(|d| d.join("engine.pid")) }

fn remember_pid(app: &AppHandle, pid: Option<u32>, key: &str) {
    let (Some(f), Some(pid)) = (pid_file(app), pid) else { return };
    if let Some(d) = f.parent() { let _ = std::fs::create_dir_all(d); }
    let _ = std::fs::write(f, format!("{pid} {}", &key[..16]));
}

/// At start: a llama-server this app started and that outlived it (killed, crashed) is ended — only
/// if that process is still a llama-server with this app's key. → whether one was.
pub fn end_left_behind(app: &AppHandle) -> bool {
    let Some(f) = pid_file(app) else { return false };
    let Ok(text) = std::fs::read_to_string(&f) else { return false };
    let _ = std::fs::remove_file(&f);
    let mut it = text.split_whitespace();
    let (Some(pid), Some(key)) = (it.next().and_then(|p| p.parse::<u32>().ok()), it.next()) else { return false };
    let Ok(mut sys) = sysinfo::System::new() else { return false };
    let pid = sysinfo::Pid::from_u32(pid);
    sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);
    let Some(p) = sys.process(pid) else { return false };
    let ours = p.name().to_string_lossy().contains("llama-server") && p.cmd().iter().any(|a| a.to_string_lossy().starts_with(key));
    if ours { p.kill(); }
    ours
}

#[cfg(windows)]
mod windows_job {
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::HANDLE;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    struct Job(HANDLE);
    unsafe impl Send for Job {}
    unsafe impl Sync for Job {}
    static JOB: OnceLock<Option<Job>> = OnceLock::new();

    /// One job for the app's lifetime; Windows ends what is in it when the app's last handle closes.
    pub fn bind(child: &tokio::process::Child) {
        let job = JOB.get_or_init(|| unsafe {
            let h = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if h.is_null() { return None; }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let ok = SetInformationJobObject(h, JobObjectExtendedLimitInformation, &info as *const _ as *const core::ffi::c_void,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32);
            if ok == 0 { None } else { Some(Job(h)) }
        });
        if let (Some(Job(h)), Some(ph)) = (job, child.raw_handle()) {
            unsafe { AssignProcessToJobObject(*h, ph as HANDLE); }
        }
    }
}

#[cfg(any(target_os = "linux", target_os = "macos"))]
fn join_path(dir: &std::path::Path, old: Option<std::ffi::OsString>) -> std::ffi::OsString {
    let mut v = vec![dir.to_path_buf()];
    if let Some(o) = old { v.extend(std::env::split_paths(&o)); }
    std::env::join_paths(v).unwrap_or_default()
}

fn tail(log: &Arc<Mutex<VecDeque<String>>>, n: usize) -> String {
    log.lock().map(|q| q.iter().rev().take(n).rev().cloned().collect::<Vec<_>>().join(" | ")).unwrap_or_default()
}

async fn health(port: u16, key: &str) -> bool {
    let c = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(2)).build();
    let Ok(c) = c else { return false };
    c.get(format!("http://127.0.0.1:{port}/health")).bearer_auth(key).send().await.map(|r| r.status().is_success()).unwrap_or(false)
}

/// The context llama-server really has (its /props). Tested by the e2e test.
async fn served_ctx(port: u16, key: &str) -> Option<u32> {
    let c = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(3)).build().ok()?;
    let v: serde_json::Value = c.get(format!("http://127.0.0.1:{port}/props")).bearer_auth(key).send().await.ok()?.json().await.ok()?;
    v["default_generation_settings"]["n_ctx"].as_u64().or_else(|| v["n_ctx"].as_u64()).map(|n| n as u32).filter(|n| *n > 0)
}

#[tauri::command]
pub async fn engine_stop(engine: State<'_, Engine>) -> Result<(), String> { engine.stop().await; Ok(()) }

#[tauri::command]
pub async fn engine_status(app: AppHandle, engine: State<'_, Engine>) -> Result<serde_json::Value, String> {
    let mut g = engine.0.lock().await;
    let running = match g.as_mut() { Some(r) => matches!(r.child.try_wait(), Ok(None)), None => false };
    let r = g.as_ref();
    Ok(serde_json::json!({
        "running": running, "id": r.map(|r| r.id.clone()), "port": r.map(|r| r.port), "on": r.map(|r| r.on.clone()),
        "log": r.map(|r| tail(&r.log, 40)), "server": find_server(&app).map(|p| p.to_string_lossy().to_string()),
    }))
}

/// At exit: the engine goes with the app (no waiting — the process is ending).
pub fn stop_now(app: &AppHandle) {
    if let Some(engine) = app.try_state::<Engine>() {
        if let Ok(mut g) = engine.0.try_lock() { if let Some(mut r) = g.take() { let _ = r.child.start_kill(); } }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_this_computer_with_a_key() {
        let a = args("/m/x.gguf", 4321, "k", 8192, Mode::Auto, 3);
        let at = |k: &str| a.iter().position(|x| x == k).map(|i| a[i + 1].clone());
        assert_eq!(at("--host").as_deref(), Some("127.0.0.1"), "never another interface");
        assert_eq!(at("--api-key").as_deref(), Some("k"));
        assert_eq!(at("--port").as_deref(), Some("4321"));
        assert!(a.contains(&"--jinja".to_string()), "tool calls with the model's own template");
        assert!(a.contains(&"--no-webui".to_string()));
        assert!(!a.contains(&"-ngl".to_string()), "the GPU by default: llama.cpp fits the layers itself");
        let cpu = args("/m/x.gguf", 1, "k", 8192, Mode::Cpu, 3);
        assert!(cpu.windows(2).any(|w| w[0] == "--device" && w[1] == "none"));
        let fixed = args("/m/x.gguf", 1, "k", 8192, Mode::Layers(20), 3);
        assert!(fixed.windows(2).any(|w| w[0] == "-ngl" && w[1] == "20"));
        assert_eq!(new_key().len(), 64);
        assert_ne!(new_key(), new_key());
    }

    #[test]
    fn where_it_runs_from_the_log() {
        let l = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let gpu = runs_on(&l(&[
            "load_backend: loaded Vulkan backend from /usr/lib/Vexyline/llama/libggml-vulkan.so",
            "llama_model_load_from_file_impl: using device Vulkan0 (NVIDIA GeForce RTX 3060) (0000:01:00.0) - 11811 MiB free",
            "load_tensors: offloading 32 repeating layers to GPU",
            "load_tensors: offloaded 33/33 layers to GPU",
        ]));
        assert_eq!(gpu, RunsOn { gpu: true, device: Some("NVIDIA GeForce RTX 3060".into()), layers: Some("33/33".into()), fallback: None });
        let lava = runs_on(&l(&[
            "0.00.094.247 I llama_prepare_model_devices: using device Vulkan0 (llvmpipe (LLVM 20.1.2, 256 bits)) (unknown id) - 7510 MiB free",
            "0.00.095.481 I load_tensors: offloaded 3/3 layers to GPU",
        ]));
        assert_eq!(lava.device.as_deref(), Some("llvmpipe (LLVM 20.1.2, 256 bits)"), "llama.cpp b13190's own line, nested parentheses");
        let mac = runs_on(&l(&["llama_model_load_from_file_impl: using device MTL0 (Apple M2) - 10922 MiB free", "load_tensors: offloaded 29/29 layers to GPU"]));
        assert_eq!(mac.device.as_deref(), Some("Apple M2"));
        let cpu = runs_on(&l(&["load_backend: loaded CPU backend from libggml-cpu-haswell.so", "load_tensors: offloaded 0/33 layers to GPU"]));
        assert!(!cpu.gpu && cpu.device.is_none());
        assert!(!runs_on(&[]).gpu);
        let d = devices("load_backend: loaded Vulkan backend\nAvailable devices:\n  Vulkan0: NVIDIA GeForce RTX 3060 (12288 MiB, 11811 MiB free)\n  MTL0: Apple M2 (10922 MiB, 10922 MiB free)\n");
        assert_eq!(d.len(), 2);
        assert_eq!(d[0]["name"], "NVIDIA GeForce RTX 3060");
        assert_eq!(d[0]["mib"], 12288);
        assert_eq!(d[1]["id"], "MTL0");
        assert!(devices("Available devices:\n").is_empty());
    }
}
