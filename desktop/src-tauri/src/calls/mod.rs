//! Calls in the Linux app (round 134): the commands the web side's RTCPeerConnection stand-in
//! (src/platform/desktop/nativeRtc.js) calls, and the "vx-rtc" event it listens to.
//! WebKitGTK as the distributions build it has no WebRTC; Windows (WebView2) and macOS (WKWebView)
//! have their own, so this exists on Linux only.

pub mod audio;
mod devices;
pub mod engine;
pub mod player;
pub mod video;

use engine::{Described, Engine, IceServerIn, TxInfo};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};
use webrtc::peer_connection::RTCIceCandidateInit;

#[derive(Default)]
pub struct Calls {
    engine: OnceLock<Arc<Engine>>,
    devices: Mutex<Option<devices::Devices>>,
    /// Who wants the microphone open: the call, and recordings by id. Open while anyone does.
    mic_users: Mutex<(bool, std::collections::HashSet<u64>)>,
    rec_n: std::sync::atomic::AtomicU64,
}

/// The microphone opened or closed to match who wants it (a call and a voice message share it).
fn mic_apply(app: &AppHandle, call: Option<bool>, rec: Option<(u64, bool)>) -> Result<(), String> {
    let calls = app.state::<Calls>();
    let want = {
        let mut u = calls.mic_users.lock().unwrap();
        if let Some(c) = call { u.0 = c; }
        if let Some((id, on)) = rec { if on { u.1.insert(id); } else { u.1.remove(&id); } }
        u.0 || !u.1.is_empty()
    };
    with_devices(app, |d| d.mic(want))
}

/// Made inside Tauri's Tokio runtime (every command that reaches it is async): its packet task runs there.
fn engine(app: &AppHandle) -> Arc<Engine> {
    let calls = app.state::<Calls>();
    calls.engine.get_or_init(|| {
        let h = app.clone();
        Engine::new(Arc::new(move |v| { let _ = h.emit("vx-rtc", v); }))
    }).clone()
}

fn with_devices<R>(app: &AppHandle, f: impl FnOnce(&devices::Devices) -> R) -> R {
    let calls = app.state::<Calls>();
    let mut d = calls.devices.lock().unwrap();
    if d.is_none() {
        let h = app.clone();
        *d = Some(devices::Devices::start(engine(app), Arc::new(move |e| { let _ = h.emit("vx-rtc", serde_json::json!({ "type": "deviceerror", "error": e })); })));
    }
    f(d.as_ref().unwrap())
}

pub fn manage(app: &tauri::App) { app.manage(Calls::default()); app.manage(player::Player::default()); }

#[tauri::command]
pub async fn rtc_new(app: AppHandle, id: String, ice_servers: Vec<IceServerIn>) -> Result<(), String> {
    let e = engine(&app);
    e.create(&id, &ice_servers).await?;
    with_devices(&app, |d| d.speakers(true));
    Ok(())
}

#[tauri::command]
pub async fn rtc_add_transceiver(app: AppHandle, id: String, kind: String, direction: String, mic: bool, active: bool) -> Result<Vec<TxInfo>, String> {
    engine(&app).add_transceiver(&id, &kind, &direction, mic, active).await
}

#[tauri::command]
pub async fn rtc_set_local(app: AppHandle, id: String) -> Result<Described, String> { engine(&app).set_local(&id).await }

#[tauri::command]
pub async fn rtc_set_remote(app: AppHandle, id: String, kind: String, sdp: String) -> Result<Described, String> {
    engine(&app).set_remote(&id, &kind, sdp).await
}

#[tauri::command]
pub async fn rtc_add_ice(app: AppHandle, id: String, candidate: String, sdp_mid: Option<String>, sdp_mline_index: Option<u16>) -> Result<(), String> {
    if candidate.len() > 1024 { return Err("candidate too long".into()); }
    engine(&app).add_ice(&id, RTCIceCandidateInit { candidate, sdp_mid, sdp_mline_index, ..Default::default() }).await
}

#[tauri::command]
pub async fn rtc_sender(app: AppHandle, id: String, index: usize, mic: Option<bool>, active: Option<bool>, source: Option<String>) -> Result<(), String> {
    // A video slot's picture: its id, or "" for none.
    engine(&app).set_sender(&id, index, mic, active, source.map(|s| if s.is_empty() { None } else { Some(s) }))
}

// ── video (round 135) ──

/// Where pictures go: one raw channel, each message [id length][id][JPEG].
#[tauri::command]
pub async fn rtc_video_sink(app: AppHandle, on_frame: tauri::ipc::Channel<tauri::ipc::InvokeResponseBody>) {
    engine(&app).set_video_sink(Some(Arc::new(move |id: &str, jpg: &[u8]| {
        let _ = on_frame.send(tauri::ipc::InvokeResponseBody::Raw(video::frame_message(id, jpg)));
    })));
}

#[derive(serde::Serialize)]
pub struct CameraOut { id: String, label: String }

#[tauri::command]
pub async fn rtc_cameras() -> Vec<CameraOut> {
    tauri::async_runtime::spawn_blocking(|| video::cameras().into_iter().map(|(id, label)| CameraOut { id, label }).collect()).await.unwrap_or_default()
}

async fn open_video(app: AppHandle, kind: video::Kind, prefix: &str) -> Result<String, String> {
    let e = engine(&app);
    let id = format!("{prefix}-{}", app.state::<Calls>().rec_n.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1);
    let (e2, id2) = (e.clone(), id.clone());
    let cap = tauri::async_runtime::spawn_blocking(move || video::start(e2, id2, kind)).await.map_err(|x| x.to_string())??;
    e.captures.0.lock().unwrap().insert(id.clone(), cap);
    Ok(id)
}

/// getUserMedia({ video }): the camera opens (its light comes on). → the picture's id.
#[tauri::command]
pub async fn rtc_cam_open(app: AppHandle, device: Option<String>) -> Result<String, String> {
    open_video(app, video::Kind::Camera(device.filter(|d| d.len() < 256)), "cam").await
}

/// getDisplayMedia(): the desktop's own picker asks what to share. → the picture's id.
#[tauri::command]
pub async fn rtc_screen_open(app: AppHandle) -> Result<String, String> { open_video(app, video::Kind::Screen, "screen").await }

/// track.stop() on a camera or screen: the device is let go.
#[tauri::command]
pub async fn rtc_video_close(app: AppHandle, id: String) {
    let cap = engine(&app).captures.0.lock().unwrap().remove(&id);
    if let Some(c) = cap { let _ = tauri::async_runtime::spawn_blocking(move || drop(c)).await; }
}

#[tauri::command]
pub async fn rtc_direction(app: AppHandle, id: String, index: usize, direction: String) -> Result<Vec<TxInfo>, String> {
    engine(&app).set_direction(&id, index, &direction).await
}

#[tauri::command]
pub async fn rtc_restart_ice(app: AppHandle, id: String) -> Result<(), String> { engine(&app).restart_ice(&id).await }

#[tauri::command]
pub async fn rtc_close(app: AppHandle, id: String) -> Result<(), String> {
    let e = engine(&app);
    e.close(&id).await;
    if e.peer_count() == 0 { with_devices(&app, |d| d.speakers(false)); }
    Ok(())
}

/// Round 137: a sound file's bytes (the request's raw body) → { id, duration } — played by the app
/// itself (player.rs), not by WebKitGTK's GStreamer.
#[tauri::command]
pub async fn audio_load(player: tauri::State<'_, player::Player>, request: tauri::ipc::Request<'_>) -> Result<serde_json::Value, String> {
    // Round 138 ("the audio is still not starting"): on Linux the webview's IPC may fall back to
    // postMessage, which sends the bytes as a JSON array of numbers, not a raw body — both are read.
    let bytes = body_bytes(request.body())?;
    let sound = tokio::task::spawn_blocking(move || player::decode(bytes)).await.map_err(|e| e.to_string())??;
    let (id, duration) = player.load(sound);
    Ok(serde_json::json!({ "id": id, "duration": duration }))
}

/// A request's bytes: a raw body, or the JSON array of numbers the postMessage IPC turns it into.
/// Tested.
pub fn body_bytes(body: &tauri::ipc::InvokeBody) -> Result<Vec<u8>, String> {
    match body {
        tauri::ipc::InvokeBody::Raw(b) => Ok(b.clone()),
        tauri::ipc::InvokeBody::Json(serde_json::Value::Array(a)) => a.iter()
            .map(|v| v.as_u64().filter(|n| *n <= 255).map(|n| n as u8).ok_or_else(|| "bytes expected".to_string()))
            .collect(),
        tauri::ipc::InvokeBody::Json(serde_json::Value::Object(o)) if o.keys().all(|k| k.parse::<usize>().is_ok()) => {
            // A typed array serialized as an object { "0": 82, "1": 73, … }.
            let mut v: Vec<(usize, u8)> = o.iter().filter_map(|(k, v)| Some((k.parse().ok()?, v.as_u64().filter(|n| *n <= 255)? as u8))).collect();
            if v.len() != o.len() { return Err("bytes expected".into()); }
            v.sort_by_key(|x| x.0);
            Ok(v.into_iter().map(|x| x.1).collect())
        }
        _ => Err("bytes expected".into()),
    }
}

/// play | pause | seek (seconds) | volume (0–1) | loop (0/1) | close.
#[tauri::command]
pub async fn audio_ctl(player: tauri::State<'_, player::Player>, id: u64, op: String, value: Option<f64>) -> Result<(), String> {
    player.control(id, &op, value)
}

/// Where each sound is (the webview asks a few times a second while something plays).
#[tauri::command]
pub async fn audio_state(player: tauri::State<'_, player::Player>, ids: Vec<u64>) -> Result<Vec<player::State>, String> {
    Ok(player.states(&ids[..ids.len().min(64)]))
}

/// How big a picture is shown now (round 137): its pictures are made that size. 0 × 0: no view.
#[tauri::command]
pub async fn rtc_video_view(app: AppHandle, id: String, w: u32, h: u32) {
    if id.len() <= 200 { engine(&app).set_view(&id, w, h); }
}

#[tauri::command]
pub async fn rtc_remote_enabled(app: AppHandle, track: String, on: bool) { engine(&app).set_remote_enabled(&track, on); }

/// getUserMedia({ audio }): the microphone opens (the system's indicator lights up).
#[tauri::command]
pub async fn rtc_mic_open(app: AppHandle) -> Result<(), String> {
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || mic_apply(&a, Some(true), None)).await.map_err(|e| e.to_string())?
}

/// track.stop(): the microphone is closed and let go.
#[tauri::command]
pub async fn rtc_mic_close(app: AppHandle) -> Result<(), String> {
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || mic_apply(&a, Some(false), None)).await.map_err(|e| e.to_string())?
}

/// A voice message or dictation (round 134 — WebKitGTK has no getUserMedia either): the cleaned
/// microphone at `rate` Hz, `chunk` samples at a time, as 16-bit little-endian PCM in base64 on
/// `on_data`. → the recording's id for rec_stop.
#[tauri::command]
pub async fn rec_start(app: AppHandle, rate: u32, chunk: usize, on_data: tauri::ipc::Channel<String>) -> Result<u64, String> {
    use base64::Engine as _;
    let id = app.state::<Calls>().rec_n.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
    engine(&app).add_tap(engine::Tap::new(id, rate, chunk, Box::new(move |samples| {
        let bytes: Vec<u8> = samples.iter().flat_map(|s| ((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()).collect();
        let _ = on_data.send(base64::engine::general_purpose::STANDARD.encode(bytes));
    })));
    let a = app.clone();
    let opened = tauri::async_runtime::spawn_blocking(move || mic_apply(&a, None, Some((id, true)))).await.map_err(|e| e.to_string())?;
    if let Err(e) = opened { engine(&app).remove_tap(id); let _ = mic_apply(&app, None, Some((id, false))); return Err(e); }
    Ok(id)
}

#[tauri::command]
pub async fn rec_stop(app: AppHandle, id: u64) -> Result<(), String> {
    engine(&app).remove_tap(id);
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || mic_apply(&a, None, Some((id, false)))).await.map_err(|e| e.to_string())?
}

/// The computer's microphones and speakers (round 139: Settings → Calls chooses).
#[tauri::command]
pub async fn rtc_audio_devices(app: AppHandle) -> serde_json::Value {
    let choice = with_devices(&app, |d| d.choice());
    tauri::async_runtime::spawn_blocking(move || devices::list(&choice)).await.unwrap_or_default()
}

/// Use this microphone / these speakers (None or "": the system's). Bounded: ids are short text.
#[tauri::command]
pub async fn rtc_audio_choose(app: AppHandle, input: Option<String>, output: Option<String>) {
    let ok = |v: Option<String>| v.filter(|s| !s.is_empty() && s.len() < 512);
    with_devices(&app, |d| d.choose(devices::Choice { input: ok(input), output: ok(output) }));
}

/// getStats' audioLevel (0..1) of the open microphone, after noise suppression.
#[tauri::command]
pub async fn rtc_mic_level(app: AppHandle) -> f32 { engine(&app).mic.level() }

#[cfg(test)]
mod tests;
