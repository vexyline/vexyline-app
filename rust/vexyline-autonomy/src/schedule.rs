//! SCHEDULES (round 74, 120; the autonomy core since round 122): `every:<min>`, `daily:HH:MM`,
//! `weekly:mon,thu@HH:MM`, `at:<RFC 3339>` (once), `event` — the normal form and the next moment.
use chrono::{DateTime, NaiveTime, TimeZone, Utc};

fn iso(t: DateTime<Utc>) -> String { t.to_rfc3339_opts(chrono::SecondsFormat::Millis, true) }

/// A schedule as written → its normal form, or why not. Pure — tested.
pub fn parse_schedule(s: &str, min_every: u32) -> Result<String, &'static str> {
    let s = s.trim();
    if s == "event" { return Ok("event".into()); }
    if let Some(m) = s.strip_prefix("every:") {
        let m: u32 = m.trim().parse().map_err(|_| "server.goal.schedule")?;
        if m < min_every { return Err("server.goal.tooOften"); }
        if m > 60 * 24 * 31 { return Err("server.goal.schedule"); }
        return Ok(format!("every:{m}"));
    }
    if let Some(t) = s.strip_prefix("daily:") {
        let t = NaiveTime::parse_from_str(t.trim(), "%H:%M").map_err(|_| "server.goal.schedule")?;
        return Ok(format!("daily:{}", t.format("%H:%M")));
    }
    // Round 120: once, at a moment ("at:2026-12-14T09:00:00-03:00") — a reminder, a one-time check.
    if let Some(t) = s.strip_prefix("at:") {
        let t = DateTime::parse_from_rfc3339(t.trim()).map_err(|_| "server.goal.schedule")?.with_timezone(&Utc);
        return Ok(format!("at:{}", iso(t)));
    }
    // Round 120: some days of the week at a time ("weekly:mon,thu@09:00"), in the goal's offset.
    if let Some(w) = s.strip_prefix("weekly:") {
        let (days, time) = w.split_once('@').ok_or("server.goal.schedule")?;
        let t = NaiveTime::parse_from_str(time.trim(), "%H:%M").map_err(|_| "server.goal.schedule")?;
        let mut ds: Vec<usize> = Vec::new();
        for d in days.split(',') {
            let i = WEEK.iter().position(|x| *x == d.trim().to_lowercase().chars().take(3).collect::<String>()).ok_or("server.goal.schedule")?;
            if !ds.contains(&i) { ds.push(i); }
        }
        if ds.is_empty() { return Err("server.goal.schedule"); }
        ds.sort_unstable();
        return Ok(format!("weekly:{}@{}", ds.iter().map(|i| WEEK[*i]).collect::<Vec<_>>().join(","), t.format("%H:%M")));
    }
    Err("server.goal.schedule")
}

/// Monday first, as chrono's `num_days_from_monday`.
const WEEK: [&str; 7] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/// When it runs next, after `from`. Pure — tested.
pub fn next_run(schedule: &str, tz_offset_min: i32, from: DateTime<Utc>) -> Option<DateTime<Utc>> {
    if let Some(m) = schedule.strip_prefix("every:") {
        let m: i64 = m.parse().ok()?;
        return Some(from + chrono::Duration::minutes(m.max(1)));
    }
    if let Some(t) = schedule.strip_prefix("at:") {
        let t = DateTime::parse_from_rfc3339(t).ok()?.with_timezone(&Utc);
        return (t > from).then_some(t);
    }
    let off = chrono::FixedOffset::east_opt(tz_offset_min * 60)?;
    let local = from.with_timezone(&off);
    if let Some(w) = schedule.strip_prefix("weekly:") {
        use chrono::Datelike;
        let (days, time) = w.split_once('@')?;
        let t = NaiveTime::parse_from_str(time, "%H:%M").ok()?;
        let on: Vec<usize> = days.split(',').filter_map(|d| WEEK.iter().position(|x| *x == d)).collect();
        for add in 0..8 {
            let day = local.date_naive() + chrono::Duration::days(add);
            if !on.contains(&(day.weekday().num_days_from_monday() as usize)) { continue; }
            let at = off.from_local_datetime(&day.and_time(t)).single()?;
            if at > local { return Some(at.with_timezone(&Utc)); }
        }
        return None;
    }
    let t = NaiveTime::parse_from_str(schedule.strip_prefix("daily:")?, "%H:%M").ok()?;
    let today = off.from_local_datetime(&local.date_naive().and_time(t)).single()?;
    let at = if today > local { today } else { today + chrono::Duration::days(1) };
    Some(at.with_timezone(&Utc))
}

