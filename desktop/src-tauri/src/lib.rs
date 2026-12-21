//! VEXYLINE FOR WINDOWS, MACOS AND LINUX (round 117 — "let's do tauri then for windows Linux and macos").
//!
//! The app is the same web build as app.vexyline.com (../../dist-web), shown in the system's webview
//! (WebView2, WKWebView, WebKitGTK). What the native side adds:
//!   · models.rs — GGUF models from Hugging Face or a file, kept in the app's data folder;
//!   · engine.rs — llama.cpp's llama-server for the model in use, on 127.0.0.1 only, a new key each
//!     start; the app talks to it like any OpenAI-compatible provider;
//!   · one window (a second launch shows it), a tray icon (tray.rs — closing hides it there), links in the system browser, downloads to Downloads,
//!     native notifications, the microphone and camera on Linux (calls, voice);
//!   · vexyline:// links open in the app (round 118): invites, pairing, rooms, shared entries, any page.
mod autonomy;
use tauri::{Emitter, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_notification::NotificationExt;

#[cfg(target_os = "linux")]
pub mod calls;
pub mod engine;
pub mod llamainstall;
pub mod media;
pub mod models;
pub mod overlay;
pub mod frame;
pub mod tray;
pub mod update;
pub mod vxfs;
pub mod vxdb;

const BOOT: &str = include_str!("boot.js");

/// The boot script with this build's facts in it. Pure — tested.
pub fn boot_script(version: &str, os: &str) -> String {
    BOOT.replace("__VEXY_VERSION__", version).replace("__VEXY_OS__", os)
}

/// Where a download goes: the Downloads folder, under its own name, never over another file. Pure — tested.
pub fn download_target(dir: &std::path::Path, suggested: &str, exists: impl Fn(&std::path::Path) -> bool) -> std::path::PathBuf {
    let clean: String = suggested.chars().map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { '_' } else { c }).collect();
    let clean = clean.trim().trim_start_matches('.').to_string();
    let name = if clean.is_empty() { "download".to_string() } else { clean };
    let first = dir.join(&name);
    if !exists(&first) { return first; }
    let (stem, ext) = match name.rsplit_once('.') { Some((s, e)) if !s.is_empty() => (s.to_string(), format!(".{e}")), _ => (name.clone(), String::new()) };
    for n in 1..1000 {
        let p = dir.join(format!("{stem} ({n}){ext}"));
        if !exists(&p) { return p; }
    }
    dir.join(format!("{stem}-{}{ext}", std::process::id()))
}

/// Only our own links reach the app (round 118). Pure — tested.
pub fn our_link(url: &str) -> bool {
    url.len() <= 4096 && url.get(..11).is_some_and(|p| p.eq_ignore_ascii_case("vexyline://"))
}

/// The vexyline:// link the app was started with (the app asks once it has loaded).
#[tauri::command]
fn deep_links(app: tauri::AppHandle) -> Vec<String> {
    app.deep_link().get_current().ok().flatten().unwrap_or_default().into_iter().map(|u| u.to_string()).filter(|u| our_link(u)).collect()
}

pub fn run() {
    let context = tauri::generate_context!();
    let mut builder = tauri::Builder::default();
    // Updates (round 118): only in a build made with the signing key's public half.
    let plugins = serde_json::to_value(&context.config().plugins).unwrap_or_default();
    if let Some(p) = update::plugin(&plugins) { builder = builder.plugin(p); }
    builder
        // A second launch shows the window that is already open (one app, one session) — and hands it
        // its vexyline:// link (the deep-link feature: Windows and Linux start the app with the link).
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // Round 137: `vexyline --action toggleMic` (a desktop's own shortcut) — done, unseen.
            if let Some(a) = overlay::action_in(&args) { overlay::fire(app, &a); return; }
            tray::show_main(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // vexyline:// links (round 118): the system opens them here; the app gets each as
        // "deep-link://new-url" and opens its page (src/navigation/openPath.js).
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(engine::Engine::default())
        .manage(models::Downloads::default())
        .manage(autonomy::Plan::default())
        .manage(tray::Tray::default())
        // Round 122: with goals running on this computer, closing the window hides it — they keep
        // their times (opening Vexyline again shows it; quitting from the menu still quits).
        .on_window_event(|window, event| {
            // Round 138: where you dragged the call overlay is kept (its "custom" place).
            if let WindowEvent::Moved(p) = event {
                if window.label() == "overlay" { overlay::keep_place(window.app_handle(), p.x, p.y); }
            }
            if let WindowEvent::Focused(f) = event {
                if window.label() == "main" { overlay::main_focus(window.app_handle(), *f); }
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Round 131: and with the tray icon's "Keep running when closed" (on by default) too.
                let app = window.app_handle();
                if window.label() == "main" && (app.state::<tray::Tray>().hides_on_close() || app.state::<autonomy::Plan>().any()) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            models::models_info,
            models::models_list,
            models::models_download,
            models::models_cancel,
            models::models_remove,
            models::models_import,
            engine::engine_start,
            engine::engine_stop,
            engine::engine_status,
            llamainstall::engine_install,
            media::media_save, media::media_reveal,
            vxfs::vxfs_put, vxfs::vxfs_get, vxfs::vxfs_del, vxfs::vxfs_list, vxfs::vxfs_free, vxfs::vxfs_reveal, vxfs::vxfs_root,
            vxdb::vxdb_list, vxdb::vxdb_read, vxdb::vxdb_write, vxdb::vxdb_del,
            deep_links,
            update::update_check,
            update::update_install,
            autonomy::autonomy_plan, autonomy::autonomy_fetch,
            tray::tray_texts,
            #[cfg(target_os = "linux")] calls::rtc_new,
            #[cfg(target_os = "linux")] calls::rtc_add_transceiver,
            #[cfg(target_os = "linux")] calls::rtc_set_local,
            #[cfg(target_os = "linux")] calls::rtc_set_remote,
            #[cfg(target_os = "linux")] calls::rtc_add_ice,
            #[cfg(target_os = "linux")] calls::rtc_sender,
            #[cfg(target_os = "linux")] calls::rtc_direction,
            #[cfg(target_os = "linux")] calls::rtc_restart_ice,
            #[cfg(target_os = "linux")] calls::rtc_close,
            #[cfg(target_os = "linux")] calls::rtc_remote_enabled,
            #[cfg(target_os = "linux")] calls::rtc_mic_open,
            #[cfg(target_os = "linux")] calls::rtc_mic_close,
            #[cfg(target_os = "linux")] calls::rtc_mic_level,
            #[cfg(target_os = "linux")] calls::rtc_audio_devices,
            #[cfg(target_os = "linux")] calls::rtc_audio_choose,
            #[cfg(target_os = "linux")] calls::rec_start,
            #[cfg(target_os = "linux")] calls::rec_stop,
            #[cfg(target_os = "linux")] calls::rtc_video_sink,
            #[cfg(target_os = "linux")] calls::rtc_cameras,
            #[cfg(target_os = "linux")] calls::rtc_cam_open,
            #[cfg(target_os = "linux")] calls::rtc_screen_open,
            #[cfg(target_os = "linux")] calls::rtc_video_close,
            #[cfg(target_os = "linux")] calls::rtc_video_view,
            #[cfg(target_os = "linux")] calls::audio_load,
            #[cfg(target_os = "linux")] calls::audio_ctl,
            #[cfg(target_os = "linux")] calls::audio_state,
            overlay::overlay_show,
            frame::window_ctl,
            overlay::overlay_state,
            overlay::shortcuts_global,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            update::manage(app);
            #[cfg(target_os = "linux")]
            calls::manage(app);
            autonomy::start(&handle);
            tray::start(&handle);
            // A model engine a killed app left running is ended first.
            if engine::end_left_behind(&handle) { eprintln!("vexyline: ended a llama-server left running"); }
            // An AppImage is not installed: it registers vexyline:// itself (the .deb, .rpm, .msi, .exe
            // and .dmg register it when installed).
            #[cfg(target_os = "linux")]
            if std::env::var_os("APPIMAGE").is_some() { let _ = app.deep_link().register_all(); }
            // The window is focused when a link arrives (macOS opens links in the running app).
            {
                let h = app.handle().clone();
                app.deep_link().on_open_url(move |_| {
                    if let Some(w) = h.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
                });
            }
            let boot = boot_script(env!("CARGO_PKG_VERSION"), std::env::consts::OS);
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Vexyline")
                .inner_size(1200.0, 820.0)
                .min_inner_size(380.0, 560.0)
                // Round 138: no system frame on Linux and Windows — the app's own (frame.rs).
                .decorations(!frame::own_frame())
                // Round 127: the page is dark from its first paint, but the webview showed its own white
                // before it loaded (WebKitGTK, WebView2) — "first flashed with white". The page's colour.
                .background_color(tauri::window::Color(12, 12, 15, 255))
                .center()
                .initialization_script(&boot)
                .on_download(move |_webview, event| {
                    use tauri::webview::DownloadEvent;
                    match event {
                        DownloadEvent::Requested { destination, .. } => {
                            let dir = dirs::download_dir().or_else(dirs::home_dir).unwrap_or_else(std::env::temp_dir);
                            let name = destination.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                            *destination = download_target(&dir, &name, |p| p.exists());
                            true
                        }
                        DownloadEvent::Finished { path, success, .. } => {
                            if success {
                                let shown = path.as_ref().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                                let _ = handle.notification().builder().title("Downloaded").body(format!("{shown} is in Downloads")).show();
                                let _ = handle.emit("vexy://downloaded", path.map(|p| p.to_string_lossy().to_string()));
                            }
                            true
                        }
                        _ => true,
                    }
                })
                .build()?;
            #[cfg(target_os = "linux")]
            linux_media(&window);
            #[cfg(debug_assertions)]
            if std::env::var("VEXYLINE_DEVTOOLS").is_ok() { window.open_devtools(); }
            let _ = &window;
            Ok(())
        })
        .build(context)
        .expect("Vexyline could not start")
        .run(|app, event| {
            // The model engine never outlives the app.
            if let RunEvent::Exit = event { engine::stop_now(app); }
        });
}

/// WebKitGTK's web features the app needs that it ships switched off (round 117 — found by the
/// desktop e2e test: "Couldn't open the local database: navigator.storage not available"): the
/// Storage API and the origin-private file system the app's database lives in (as in Safari).
pub const WEBKIT_FEATURES: [&str; 5] = ["StorageAPI", "StorageAPIEstimate", "FileSystem", "AccessHandle", "FileSystemWritableStream"];

/// Turn WebKitGTK features on by name (WebKitGTK 2.42+; looked up at run time — on an older one
/// nothing happens). → how many were turned on.
#[cfg(target_os = "linux")]
fn webkit_features_on(settings: *mut std::ffi::c_void, names: &[&str]) -> usize {
    use std::ffi::{c_char, c_int, c_void, CStr};
    type All = unsafe extern "C" fn() -> *mut c_void;
    type Len = unsafe extern "C" fn(*mut c_void) -> usize;
    type Get = unsafe extern "C" fn(*mut c_void, usize) -> *mut c_void;
    type Id = unsafe extern "C" fn(*mut c_void) -> *const c_char;
    type Set = unsafe extern "C" fn(*mut c_void, *mut c_void, c_int);
    type Unref = unsafe extern "C" fn(*mut c_void);
    unsafe fn sym<T>(name: &CStr) -> Option<T> {
        let p = libc::dlsym(libc::RTLD_DEFAULT, name.as_ptr());
        if p.is_null() { None } else { Some(std::mem::transmute_copy::<*mut c_void, T>(&p)) }
    }
    unsafe {
        let (Some(all), Some(len), Some(get), Some(id), Some(set), Some(unref)) = (
            sym::<All>(c"webkit_settings_get_all_features"), sym::<Len>(c"webkit_feature_list_get_length"),
            sym::<Get>(c"webkit_feature_list_get"), sym::<Id>(c"webkit_feature_get_identifier"),
            sym::<Set>(c"webkit_settings_set_feature_enabled"), sym::<Unref>(c"webkit_feature_list_unref"),
        ) else { return 0 };
        let list = all();
        if list.is_null() { return 0; }
        let mut n = 0;
        for i in 0..len(list) {
            let f = get(list, i);
            let name = id(f);
            if name.is_null() { continue; }
            if names.contains(&CStr::from_ptr(name).to_string_lossy().as_ref()) { set(settings, f, 1); n += 1; }
        }
        unref(list);
        n
    }
}

/// WebKitGTK keeps the microphone, camera and WebRTC off and refuses their permission requests:
/// on for this window (it shows only the app), so calls and voice messages work as on the web. And
/// the storage features above — then the page loads again, now with them.
#[cfg(target_os = "linux")]
fn linux_media(window: &tauri::WebviewWindow) {
    let _ = window.with_webview(|wv| {
        use webkit2gtk::{glib::prelude::Cast, PermissionRequestExt, SettingsExt, WebViewExt};
        let view = wv.inner();
        if let Some(s) = WebViewExt::settings(&view) {
            s.set_enable_media_stream(true);
            s.set_enable_webrtc(true);
            s.set_enable_mediasource(true);
            s.set_media_playback_requires_user_gesture(false);
            s.set_enable_developer_extras(cfg!(debug_assertions));
            use webkit2gtk::glib::translate::ToGlibPtr;
            let raw: *mut webkit2gtk::ffi::WebKitSettings = s.to_glib_none().0;
            if webkit_features_on(raw.cast(), &WEBKIT_FEATURES) > 0 { view.reload(); }
        }
        view.connect_permission_request(|_, req| {
            let media = req.clone().downcast::<webkit2gtk::UserMediaPermissionRequest>().is_ok();
            let notify = req.clone().downcast::<webkit2gtk::NotificationPermissionRequest>().is_ok();
            if media || notify { req.allow(); true } else { false }
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_boot_script_says_which_app_it_is() {
        let s = boot_script("1.2.3", "linux");
        assert!(s.contains("version: '1.2.3'") && s.contains("os: 'linux'") && !s.contains("__VEXY_VERSION__") && !s.contains("__VEXY_OS__"));
        assert!(s.contains("plugin:opener|open_url"), "web addresses open in the system browser");
    }

    #[test]
    fn links_may_open_in_the_system_browser() {
        // Round 132: "opener:allow-open-url" alone has no URL scope — the plugin refused every address.
        let cap = include_str!("../capabilities/default.json");
        assert!(cap.contains("\"opener:allow-open-url\"") && cap.contains("\"opener:allow-default-urls\""));
    }

    #[test]
    fn downloads_never_overwrite_and_never_leave_the_folder() {
        let dir = std::path::Path::new("/home/u/Downloads");
        let taken = ["/home/u/Downloads/report.pdf", "/home/u/Downloads/report (1).pdf"];
        let exists = |p: &std::path::Path| taken.iter().any(|t| std::path::Path::new(t) == p);
        assert_eq!(download_target(dir, "notes.md", exists), dir.join("notes.md"));
        assert_eq!(download_target(dir, "report.pdf", exists), dir.join("report (2).pdf"));
        assert_eq!(download_target(dir, "../../etc/passwd", exists), dir.join("_.._etc_passwd"));
        assert_eq!(download_target(dir, "", exists), dir.join("download"));
        assert_eq!(download_target(dir, ".bashrc", exists), dir.join("bashrc"));
    }

    #[test]
    fn only_our_links_reach_the_app() {
        assert!(our_link("vexyline://rooms/abc") && our_link("VEXYLINE://invite?url=x"));
        assert!(!our_link("https://evil.example/") && !our_link("vexyline:/x") && !our_link("file:///etc/passwd"));
        assert!(!our_link(&format!("vexyline://{}", "a".repeat(5000))));
    }
}
