//! GOALS ON THIS COMPUTER (round 122, asked: "autonomy in Rust on the client too — on the desktop the
//! app can always be running"). The app keeps the goals of rooms on no host (and encrypted ones); this
//! side keeps TIME for them with the host's own rules (vexyline-autonomy): one sleep until the next goal,
//! then "vexy://goals-due" with the ids to the app, which runs them. A webview hidden or in the
//! background has its timers slowed; this thread is not. And with goals running, closing the window
//! hides it instead of quitting (opening Vexyline again shows it).
//!
//! Round 123 ("the device-goal runner itself in Rust"): REMINDERS and ALARMS fire from here — the
//! notification is shown by this side (the window may be hidden and its page asleep), an alarm brings
//! the window up and asks for attention; the app then posts the message and logs it. A goal's SOURCES
//! are fetched here (`autonomy_fetch`: public addresses only, no browser CORS, size and time limits),
//! and its RULES are the core's (vexyline-autonomy::rails — the app's agent loop checks the same).
use std::sync::Mutex;
use std::time::Duration;

use chrono::{DateTime, TimeZone, Utc};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Notify;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Planned {
    pub id: String,
    pub schedule: String,
    /// When the app already knows it (ms since 1970); else worked out here from the schedule.
    #[serde(default)]
    pub next_run_at: Option<i64>,
    #[serde(default)]
    pub tz_offset_min: i32,
    /// think | notify | alarm (round 123)
    #[serde(default)]
    pub action: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub text: Option<String>,
}

/// One planned goal: when, and what this side does itself when it is due.
#[derive(Clone, Debug, PartialEq)]
pub struct Slot { pub id: String, pub at: Option<DateTime<Utc>>, pub say: Option<Say> }
/// A reminder or an alarm this side shows itself. Pure data.
#[derive(Clone, Debug, PartialEq)]
pub struct Say { pub title: String, pub text: String, pub alarm: bool }

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Next { pub id: String, pub next_run_at: Option<i64> }

#[derive(Default)]
pub struct Plan {
    goals: Mutex<Vec<Slot>>,
    changed: Notify,
}

impl Plan {
    /// Goals running? (closing the window then hides it)
    pub fn any(&self) -> bool { self.goals.lock().map(|g| g.iter().any(|s| s.at.is_some())).unwrap_or(false) }
}

/// Each goal's next moment: the app's, or from its schedule by the host's rules. Pure — tested.
pub fn plan_of(list: &[Planned], now: DateTime<Utc>) -> Vec<Slot> {
    list.iter().map(|g| {
        let at = g.next_run_at.and_then(|ms| Utc.timestamp_millis_opt(ms).single())
            .or_else(|| vexyline_autonomy::schedule::next_run(&g.schedule, g.tz_offset_min, now));
        let say = match g.action.as_deref() {
            Some(a @ ("notify" | "alarm")) => g.text.as_deref().map(str::trim).filter(|t| !t.is_empty()).map(|t| Say {
                title: g.title.clone().filter(|x| !x.trim().is_empty()).unwrap_or_else(|| if a == "alarm" { "Alarm".into() } else { "Reminder".into() }),
                text: t.chars().take(1000).collect(), alarm: a == "alarm" }),
            _ => None,
        };
        Slot { id: g.id.clone(), at, say }
    }).collect()
}

/// The app's active goals, as they are now. → each one's next moment (the app shows the same).
#[tauri::command]
pub fn autonomy_plan(app: AppHandle, goals: Vec<Planned>) -> Vec<Next> {
    let plan = plan_of(&goals, Utc::now());
    let out = plan.iter().map(|s| Next { id: s.id.clone(), next_run_at: s.at.map(|t| t.timestamp_millis()) }).collect();
    let p = app.state::<Plan>();
    if let Ok(mut g) = p.goals.lock() { *g = plan; }
    p.changed.notify_one();
    out
}

/// The clock: sleeps until the next goal (or a change), then tells the app which are due.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            let (due, says, next) = {
                let p = app.state::<Plan>();
                let mut g = match p.goals.lock() { Ok(g) => g, Err(_) => return };
                let times: Vec<Option<DateTime<Utc>>> = g.iter().map(|s| s.at).collect();
                let s = vexyline_autonomy::soonest(&times, Utc::now());
                let ids: Vec<String> = s.due.iter().map(|i| g[*i].id.clone()).collect();
                let says: Vec<Say> = s.due.iter().filter_map(|i| g[*i].say.clone()).collect();
                // Told once; the app plans them again after they ran.
                for i in &s.due { g[*i].at = None; }
                (ids, says, s.next)
            };
            // Round 123: reminders and alarms shown from here — the page may be asleep.
            for say in &says { show(&app, say); }
            if !due.is_empty() { let _ = app.emit("vexy://goals-due", due); }
            let wait = next.map(|t| (t - Utc::now()).to_std().unwrap_or(Duration::from_millis(250))).unwrap_or(Duration::from_secs(3600));
            let p = app.state::<Plan>();
            tokio::select! {
                _ = tokio::time::sleep(wait.min(Duration::from_secs(3600))) => {},
                _ = p.changed.notified() => {},
            }
        }
    });
}

/// A reminder's notification; an alarm also brings the window up and asks for attention (the app rings).
fn show(app: &AppHandle, say: &Say) {
    use tauri_plugin_notification::NotificationExt;
    let title = if say.alarm { format!("⏰ {}", say.title) } else { say.title.clone() };
    let _ = app.notification().builder().title(title).body(say.text.clone()).show();
    if say.alarm {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus();
            let _ = w.request_user_attention(Some(tauri::UserAttentionType::Critical));
        }
    }
}

/// Is this address public (not this computer, not the local network)? Pure — tested.
pub fn public_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v) => !(v.is_private() || v.is_loopback() || v.is_link_local() || v.is_broadcast() || v.is_unspecified() || v.is_documentation() || v.octets()[0] == 100 && (v.octets()[1] & 0xC0) == 64 || v.octets()[0] == 0),
        std::net::IpAddr::V6(v) => !(v.is_loopback() || v.is_unspecified() || (v.segments()[0] & 0xfe00) == 0xfc00 || (v.segments()[0] & 0xffc0) == 0xfe80 || v.to_ipv4_mapped().is_some_and(|m| !public_ip(std::net::IpAddr::V4(m)))),
    }
}

#[derive(Serialize)]
pub struct Fetched { #[serde(rename = "type")] pub kind: String, pub text: String }

/// A goal's source (round 123): fetched here — public addresses only (checked after resolving, and
/// pinned to that address), 20 s, at most 2 MB, no redirects to elsewhere.
#[tauri::command]
pub async fn autonomy_fetch(url: String) -> Result<Fetched, String> {
    let u = reqwest::Url::parse(&url).map_err(|_| "Not a web address.".to_string())?;
    if !matches!(u.scheme(), "http" | "https") { return Err("Only http(s) addresses.".into()); }
    let host = u.host_str().ok_or("No host.")?.to_string();
    let port = u.port_or_known_default().unwrap_or(443);
    let addrs: Vec<std::net::SocketAddr> = tokio::net::lookup_host((host.as_str(), port)).await.map_err(|e| format!("{host}: {e}"))?.collect();
    let addr = *addrs.first().ok_or("No address.")?;
    if addrs.iter().any(|a| !public_ip(a.ip())) { return Err(format!("{host} is not a public address.")); }
    let client = reqwest::Client::builder().resolve(&host, addr).redirect(reqwest::redirect::Policy::none()).timeout(Duration::from_secs(20))
        .user_agent("Mozilla/5.0 (Vexyline goals)").build().map_err(|e| e.to_string())?;
    let res = client.get(u).header("Accept", "application/rss+xml, application/atom+xml, application/json, text/xml, text/html;q=0.8").send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() { return Err(format!("HTTP {}", res.status().as_u16())); }
    let kind = res.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").to_lowercase();
    let mut body: Vec<u8> = Vec::new();
    let mut stream = res.bytes_stream();
    use futures_util::StreamExt;
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| e.to_string())?;
        if body.len() + chunk.len() > 2_000_000 { return Err("Too large.".into()); }
        body.extend_from_slice(&chunk);
    }
    Ok(Fetched { kind, text: String::from_utf8_lossy(&body).into_owned() })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn plans_with_the_hosts_rules() {
        let now = Utc.with_ymd_and_hms(2026, 12, 13, 19, 30, 0).unwrap();
        let p = plan_of(&[
            Planned { id: "a".into(), schedule: "daily:16:40".into(), next_run_at: None, tz_offset_min: -180, action: None, title: None, text: None },
            Planned { id: "b".into(), schedule: "every:60".into(), next_run_at: Some(now.timestamp_millis() + 5000), tz_offset_min: 0, action: Some("alarm".into()), title: Some("Ada".into()), text: Some(" Wake up ".into()) },
            Planned { id: "c".into(), schedule: "every:60".into(), next_run_at: None, tz_offset_min: 0, action: Some("notify".into()), title: None, text: Some("Stretch".into()) },
            Planned { id: "d".into(), schedule: "every:60".into(), next_run_at: None, tz_offset_min: 0, action: Some("think".into()), title: None, text: Some("x".into()) },
        ], now);
        assert_eq!(p[0].at, Some(Utc.with_ymd_and_hms(2026, 12, 13, 19, 40, 0).unwrap()), "4:40 pm in Chile");
        assert_eq!(p[1].at.map(|t| t.timestamp_millis()), Some(now.timestamp_millis() + 5000), "the app's own time kept");
        assert_eq!(p[1].say, Some(Say { title: "Ada".into(), text: "Wake up".into(), alarm: true }), "an alarm this side shows");
        assert_eq!(p[2].say.as_ref().map(|s| (s.title.as_str(), s.alarm)), Some(("Reminder", false)));
        assert_eq!(p[3].say, None, "a check is the app's");
        assert_eq!(p[0].say, None);
    }
    #[test]
    fn only_public_addresses() {
        for bad in ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"] {
            assert!(!public_ip(bad.parse().unwrap()), "{bad}");
        }
        for ok in ["1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"] { assert!(public_ip(ok.parse().unwrap()), "{ok}"); }
    }
    #[tokio::test]
    async fn sources_never_reach_this_computer() {
        let e = autonomy_fetch("http://127.0.0.1:9/feed".into()).await.err().unwrap();
        assert!(e.contains("not a public address"), "{e}");
        let e = autonomy_fetch("http://localhost:8080/".into()).await.err().unwrap();
        assert!(e.contains("not a public address"), "{e}");
        assert!(autonomy_fetch("file:///etc/passwd".into()).await.is_err());
    }
}
