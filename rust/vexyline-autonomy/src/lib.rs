//! THE AUTONOMY CORE (round 122). What makes a goal run — its schedule — and what a watch looks
//! for, as pure functions with no I/O: the host (vexyline-server) and the desktop app (desktop/src-tauri)
//! use the same rules, so a goal behaves the same wherever it runs. Fetching, models and storage stay
//! with each side.
pub mod rails;
pub mod schedule;
pub mod watch;

/// The earliest of these moments that is due by `now` → its index; the next one to wait for otherwise.
/// Pure — tested. (The desktop app's scheduler: one sleep until the next goal.)
pub fn soonest(times: &[Option<chrono::DateTime<chrono::Utc>>], now: chrono::DateTime<chrono::Utc>) -> Soonest {
    let mut due = Vec::new();
    let mut next: Option<chrono::DateTime<chrono::Utc>> = None;
    for (i, t) in times.iter().enumerate() {
        match t {
            Some(t) if *t <= now => due.push(i),
            Some(t) => { if next.map_or(true, |n| *t < n) { next = Some(*t); } }
            None => {}
        }
    }
    Soonest { due, next }
}
#[derive(Debug, PartialEq)]
pub struct Soonest { pub due: Vec<usize>, pub next: Option<chrono::DateTime<chrono::Utc>> }

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{TimeZone, Utc};
    #[test]
    fn schedules_and_the_soonest() {
        assert_eq!(schedule::parse_schedule("daily:4:40", 15).unwrap_or_default(), "daily:04:40");
        assert_eq!(schedule::parse_schedule("every:5", 15), Err("server.goal.tooOften"));
        let now = Utc.with_ymd_and_hms(2026, 12, 13, 19, 30, 0).unwrap();
        // 16:40 in Chile (UTC−3) is 19:40 UTC.
        assert_eq!(schedule::next_run("daily:16:40", -180, now), Some(Utc.with_ymd_and_hms(2026, 12, 13, 19, 40, 0).unwrap()));
        let s = soonest(&[Some(now), None, Some(now + chrono::Duration::minutes(5)), Some(now + chrono::Duration::minutes(2))], now);
        assert_eq!(s.due, vec![0]);
        assert_eq!(s.next, Some(now + chrono::Duration::minutes(2)));
    }
    #[test]
    fn watches() {
        assert_eq!(watch::number("1,234.5"), Some(1234.5));
        assert!(watch::met(&watch::When::Above(10.0), Some("9"), "11"));
        assert!(!watch::met(&watch::When::Above(10.0), Some("11"), "12"), "edge-triggered");
    }
}
