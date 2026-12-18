//! WATCHERS (round 120 — "optimized so it is really autonomic"). A goal can watch a page or an API
//! WITHOUT the model: on its schedule the host fetches the address (page.rs: public addresses only,
//! pinned, size and time limits), picks one value and compares it with the last one. Only when the
//! condition BECOMES true does anything happen — the assistant is woken with the value, or (a notify
//! goal) the person is told straight away. A quiet check costs no tokens and leaves no log line.
//!
//!   pick   ""              the page's text (for changed / contains / missing)
//!          "/a/0/price"    a JSON pointer into a JSON answer
//!          "after:Price"   the first number after that label in the text
//!   when   changed | above:<n> | below:<n> | contains:<text> | missing:<text>
//!          new — round 121: NEW ITEMS in an RSS / Atom feed (pick "") or a JSON list (pick "/items")
//!
//! Edge-triggered: "above:100000" fires when the value goes above, not at every check while it stays
//! there; the first look counts as "was not" (already above → told once), except `changed`, whose
//! first look is only the baseline.
//!
//! Round 122: the PURE part lives here (vexyline-autonomy) — the host fetches (vexyline-server/watch.rs),
//! the desktop app can use the same rules.
use serde_json::{json, Value};

#[derive(Debug, Clone, PartialEq)]
pub enum When { Changed, Above(f64), Below(f64), Contains(String), Missing(String), New }

#[derive(Debug, Clone, PartialEq)]
pub struct Watch { pub url: String, pub pick: String, pub when: When }

/// What was written → a watch, or why not (a message key). Pure — tested.
/// `url_ok`: may this address be looked at? (the host: public addresses only — page.rs)
pub fn parse_with(v: &Value, url_ok: impl Fn(&str) -> bool) -> Result<Watch, &'static str> {
    let url = v["url"].as_str().unwrap_or("").trim().to_string();
    if url.len() > 2000 || !url_ok(&url) { return Err("server.goal.watchUrl"); }
    let pick = v["pick"].as_str().unwrap_or("").trim().to_string();
    if pick.chars().count() > 200 || !(pick.is_empty() || pick.starts_with('/') || pick.starts_with("after:")) { return Err("server.goal.watchPick"); }
    let w = v["when"].as_str().unwrap_or("changed").trim();
    let num = |s: &str| s.trim().replace(',', "").parse::<f64>().ok().filter(|x| x.is_finite());
    let text = |s: &str| { let s = s.trim(); if s.is_empty() || s.chars().count() > 200 { None } else { Some(s.to_string()) } };
    let when = if w == "changed" { When::Changed } else if w == "new" { When::New }
        else if let Some(x) = w.strip_prefix("above:") { When::Above(num(x).ok_or("server.goal.watchWhen")?) }
        else if let Some(x) = w.strip_prefix("below:") { When::Below(num(x).ok_or("server.goal.watchWhen")?) }
        else if let Some(x) = w.strip_prefix("contains:") { When::Contains(text(x).ok_or("server.goal.watchWhen")?) }
        else if let Some(x) = w.strip_prefix("missing:") { When::Missing(text(x).ok_or("server.goal.watchWhen")?) }
        else { return Err("server.goal.watchWhen") };
    Ok(Watch { url, pick, when })
}

pub fn when_text(w: &When) -> String {
    match w {
        When::Changed => "changed".into(), When::Above(x) => format!("above:{x}"), When::Below(x) => format!("below:{x}"),
        When::Contains(t) => format!("contains:{t}"), When::Missing(t) => format!("missing:{t}"), When::New => "new".into(),
    }
}
pub fn to_json(w: &Watch) -> Value { json!({ "url": w.url, "pick": w.pick, "when": when_text(&w.when) }) }

/// A number in text: "1,234.5", "$ 99", "−3". Pure — tested.
pub fn number(s: &str) -> Option<f64> {
    let re = regex::Regex::new(r"[-−]?\d[\d,]*(?:\.\d+)?").ok()?;
    let m = re.find(s)?;
    m.as_str().replace(',', "").replace('−', "-").parse::<f64>().ok()
}

/// The value at `pick` in what the address answered. Pure — tested.
pub fn pick(text: &str, pick: &str) -> Option<String> {
    if pick.is_empty() {
        let t = text.split_whitespace().collect::<Vec<_>>().join(" ");
        return if t.is_empty() { None } else { Some(t.chars().take(4000).collect()) };
    }
    if pick.starts_with('/') {
        let v: Value = serde_json::from_str(text).ok()?;
        let x = v.pointer(pick)?;
        return Some(match x { Value::String(s) => s.clone(), Value::Null => return None, other => other.to_string() }.chars().take(4000).collect());
    }
    let label = pick.strip_prefix("after:")?.trim();
    let re = regex::Regex::new(&format!("(?i){}", regex::escape(label))).ok()?;
    let at = re.find(text)?.end();
    number(&text[at..].chars().take(200).collect::<String>()).map(|n| n.to_string())
}

/// Does this look make the condition BECOME true? Pure — tested.
pub fn met(when: &When, prev: Option<&str>, now: &str) -> bool {
    let holds = |v: Option<&str>| -> bool {
        let Some(v) = v else { return false };
        match when {
            When::Changed | When::New => false,
            When::Above(x) => number(v).is_some_and(|n| n > *x),
            When::Below(x) => number(v).is_some_and(|n| n < *x),
            When::Contains(t) => v.to_lowercase().contains(&t.to_lowercase()),
            When::Missing(t) => !v.to_lowercase().contains(&t.to_lowercase()),
        }
    };
    match when {
        When::Changed => prev.is_some_and(|p| p != now),
        _ => holds(Some(now)) && !holds(prev),
    }
}

fn decode(s: &str) -> String {
    let s = s.trim();
    let s = s.strip_prefix("<![CDATA[").and_then(|x| x.strip_suffix("]]>")).unwrap_or(s);
    s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'").trim().to_string()
}

/// The items of a feed (RSS <item>, Atom <entry>) or of a JSON list → [(key, label)], newest first
/// as the source lists them. Pure — tested.
pub fn items(raw: &str, pick: &str) -> Option<Vec<(String, String)>> {
    let mut out: Vec<(String, String)> = Vec::new();
    if pick.starts_with('/') || raw.trim_start().starts_with('[') || raw.trim_start().starts_with('{') {
        let v: Value = serde_json::from_str(raw).ok()?;
        let list = if pick.is_empty() { &v } else { v.pointer(pick)? };
        for el in list.as_array()? {
            let s = |k: &str| el.get(k).and_then(|x| match x { Value::String(s) => Some(s.clone()), Value::Number(n) => Some(n.to_string()), _ => None });
            let key = ["id", "guid", "url", "link", "href", "hash", "txid", "key"].iter().find_map(|k| s(k)).unwrap_or_else(|| el.to_string());
            let title = ["title", "name", "text", "summary", "subject"].iter().find_map(|k| s(k));
            let link = ["url", "link", "href"].iter().find_map(|k| s(k));
            let label = match (title, link) { (Some(t), Some(l)) => format!("{t} — {l}"), (Some(t), None) => t, (None, Some(l)) => l, (None, None) => key.clone() };
            out.push((key.chars().take(300).collect(), label.chars().take(300).collect()));
        }
        return Some(out);
    }
    let re_item = regex::Regex::new(r"(?is)<(item|entry)\b[^>]*>(.*?)</(item|entry)>").ok()?;
    let tag = |body: &str, name: &str| -> Option<String> {
        let re = regex::Regex::new(&format!(r"(?is)<{name}\b[^>]*>(.*?)</{name}>")).ok()?;
        re.captures(body).map(|c| decode(&c[1])).filter(|x| !x.is_empty())
    };
    let href = regex::Regex::new(r#"(?is)<link\b[^>]*href=["']([^"']+)["']"#).ok()?;
    for c in re_item.captures_iter(raw) {
        let body = &c[2];
        let title = tag(body, "title");
        let link = tag(body, "link").filter(|l| l.starts_with("http")).or_else(|| href.captures(body).map(|h| decode(&h[1])));
        let key = tag(body, "guid").or_else(|| tag(body, "id")).or_else(|| link.clone()).or_else(|| title.clone());
        let Some(key) = key else { continue };
        let label = match (title, link) { (Some(t), Some(l)) => format!("{t} — {l}"), (Some(t), None) => t, (None, Some(l)) => l, (None, None) => key.clone() };
        out.push((key.chars().take(300).collect(), label.chars().take(300).collect()));
    }
    if out.is_empty() && !raw.to_lowercase().contains("<rss") && !raw.to_lowercase().contains("<feed") { return None; }
    Some(out)
}

/// The items not seen at the last look; the first look is the baseline (nothing). Pure — tested.
pub fn new_items(prev: Option<&str>, now: &[(String, String)]) -> Vec<(String, String)> {
    let Some(prev) = prev else { return Vec::new() };
    let seen: Vec<String> = serde_json::from_str(prev).unwrap_or_default();
    now.iter().filter(|(k, _)| !seen.contains(k)).cloned().collect()
}

/// What one look found: what to keep for the next look, and — when the condition became true — the
/// value to act on.
pub struct Look { pub keep: String, pub fired: Option<String> }

