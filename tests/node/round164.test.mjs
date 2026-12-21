/**
 * Round 164 — "Continue and continue after this":
 *  - security: connections are bounded — an account has at most 40 open (the next is refused 429), a
 *    device keeps its newest 6 (the oldest is let go), a connection silent for 2 minutes is closed
 *    (tests/round164.rs); a device none of whose sessions can be used any more leaves the list and gets
 *    no more notifications (swept hourly);
 *  - a branch shows what merging it would bring, file by file and line by line, before deciding;
 *  - a file's last newline no longer shows as an extra empty line ("+3" for two lines);
 *  - blocks for the wallet come in base64 the JSON way too (a third smaller).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const host = (f) => src(`server/crates/vexyline-server/src/${f}`);

{
  const hub = host('hub.rs');
  assert.match(hub, /pub const SOCKETS_PER_ACCOUNT: usize = 40;/);
  assert.match(hub, /pub const SOCKETS_PER_DEVICE: usize = 6;/);
  assert.match(hub, /if list\.len\(\) > SOCKETS_PER_DEVICE \{ let \(_, oldest\) = list\.remove\(0\); oldest\.notify_one\(\); \}/, 'the oldest goes, not the new one');
  const ws = host('ws.rs');
  assert.match(ws, /let Some\(\(id, kick\)\) = st\.hub\.open_socket\(&caller\.account\.id, &caller\.device_id\) else \{\s*return Err\(ApiError::new\(ErrorCode::RateLimited/, 'checked before upgrading');
  assert.match(ws, /impl Drop for Slot \{\s*fn drop\(&mut self\) \{ self\.st\.hub\.close_socket/, 'freed when it ends — or never starts');
  assert.match(ws, /_ = slot\.kick\.notified\(\) => break,/);
  assert.match(ws, /const SILENT: Duration = Duration::from_secs\(120\);/);
  assert.match(ws, /if heard\.elapsed\(\) > SILENT \{ break; \}/);
  // The app backs off when a connection is refused (1 s … 30 s).
  assert.match(src('src/services/server/connection.js'), /RECONNECTS with backoff \(1 s … 30 s, jittered\)/);
  ok('connections: 40 an account, the newest 6 a device, closed after 2 silent minutes; the app backs off');
}

{
  const a = host('auth.rs');
  assert.match(a, /pub async fn sweep_devices\(pool: &SqlitePool\) -> ApiResult<u64>/);
  assert.match(a, /UPDATE devices SET revoked_at = \?1, push_token = NULL WHERE revoked_at IS NULL AND NOT EXISTS/);
  assert.match(a, /s\.revoked_at IS NULL AND s\.refresh_expires_at > \?1/);
  const g = host('goals.rs');
  assert.match(g, /if devices_due\(\) \{ if let Ok\(n\) = crate::auth::sweep_devices\(&st\.db\)\.await/);
  assert.match(g, /last\.is_some_and\(\|t\| t\.elapsed\(\) < Duration::from_secs\(3600\)\)/, 'at most once an hour');
  ok('a device with no usable session leaves the list and its push token goes (hourly)');
}

{
  const h = src('src/screens/notebook/ProjectHistoryScreen.js');
  assert.match(h, /navigation\.navigate\('ProjectChange', \{ serverId, entryId, canEdit, preview: current\.name \}\)/);
  assert.match(h, /t\('history\.preview\.open', 'See what it changes'\)/);
  assert.match(h, /\{!!current\.ahead && \(/, 'only when the branch has changes');
  const c = src('src/screens/notebook/ProjectChangeScreen.js');
  // Round 165: a `since` comparison sits between the two.
  // Round 173: the server as it is now (serverNow.current) — a live update of it no longer reloads the change.
  assert.match(c, /loadChange\((?:server|serverNow\.current), entryId, preview \? \{ to: preview \} : (?:since \? \{ from: since\.id \} : )?\{ to: commit\?\.id \}\)/, 'the host diffs a branch from where it split');
  // Round 165: nor when comparing a version with now (`!since`).
  assert.match(c, /const may = !!canEdit && !branch && !preview(?: && !since)?;/, 'nothing to bring back or undo in a preview');
  assert.match(c, /t\('history\.preview\.title', 'What “\{\{branch\}\}” changes'/);
  // The host: `to` a branch and no `from` → from the branch's base.
  assert.match(host('workspace.rs'), /At::Branch\(b\) => Some\(b\.base\.clone\(\)\),/);
  ok('a branch: "See what it changes" — what merging brings, before deciding');
}

{
  const h = host('history.rs');
  assert.match(h, /fn shown_lines\(t: &str\) -> Vec<&str> \{ let mut l = lines\(t\); if t\.ends_with\('\\n'\) \{ l\.pop\(\); \} l \}/);
  assert.match(h, /if a == b && before != after \{ \(a, b\) = \(lines\(before\), lines\(after\)\); \}/, 'a change of only the last newline still shows');
  assert.match(h, /fn lines\(t: &str\) -> Vec<&str> \{ if t\.is_empty\(\) \{ vec!\[\] \} else \{ t\.split\('\\n'\)\.collect\(\) \} \}/, 'merges keep exact lines');
  const cp = host('chainproxy.rs');
  assert.match(cp, /pub fn as_b64\(mut b: Value\) -> Value \{/);
  assert.match(cp, /let blocks = if d\["enc"\] == "b64" \{ blocks\.into_iter\(\)\.map\(as_b64\)\.collect\(\) \} else \{ blocks \};/);
  ok('diffs count lines as people do; JSON-way blocks in base64 when asked');
}

{
  const keys = ['history.preview.title', 'history.preview.subtitle', 'history.preview.lead', 'history.preview.open'];
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  for (const lang of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const dir = `${root}/src/i18n/locales/${lang}`;
    const all = {};
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) all[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    for (const k of keys) assert.equal(typeof get(all, k), 'string', `${lang}: ${k}`);
    assert.match(get(all, 'history.preview.title'), /\{\{branch\}\}/, lang);
    for (const n of ['added', 'changed', 'removed']) assert.match(get(all, 'history.preview.lead'), new RegExp(`\\{\\{${n}\\}\\}`), `${lang}: ${n}`);
  }
  ok('the new texts in all 11 languages');
}
