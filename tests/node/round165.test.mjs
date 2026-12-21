/**
 * Round 165 — "Continue and continue after this" (continued):
 *  - a change's page has "Compare with now": everything that changed from that version to the live project;
 *  - a project's history comes 60 at a time, with "Show earlier changes" (the app showed only the newest 60
 *    of up to 300 kept) — snb.history { before } / { more } (tests/round165.rs).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const host = (f) => src(`server/crates/vexyline-server/src/${f}`);

{
  const c = src('src/screens/notebook/ProjectChangeScreen.js');
  assert.match(c, /since \? \{ from: since\.id \} : \{ to: commit\?\.id \}/, 'from that version to the live project (no `to`)');
  assert.match(c, /navigation\.push\('ProjectChange', \{ serverId, entryId, canEdit, since: commit \}\)/);
  assert.match(c, /\{!!data && !!commit && !preview && !since && !branch && \(/, 'only on a live-project change');
  assert.match(c, /const may = !!canEdit && !branch && !preview && !since;/, 'nothing to undo or bring back in a comparison');
  assert.match(c, /since \? t\('history\.since\.none', 'Nothing has changed since then\.'\)/);
  // The host: `from` a commit and no `to` → the live project.
  assert.match(host('workspace.rs'), /let Some\(x\) = spec\.map\(str::trim\)\.filter\(\|x\| !x\.is_empty\(\) && \*x != history::MAIN && \*x != "live"\) else \{ return Ok\(At::Live\) \};/);
  ok('"Compare with now": a version against the live project, read-only');
}

{
  const w = host('workspace.rs');
  assert.match(w, /pub async fn history_view\(st: &AppState, s: &Scope, id: &str, branch: Option<&str>, before: Option<&str>\) -> Done/);
  assert.match(w, /let mut page = history::log_from\(&st\.db, &owner, &p\.id, start, HISTORY_PAGE \+ 1\)\.await;/, 'one more than a page tells whether there are older ones');
  assert.match(w, /const HISTORY_PAGE: i64 = 60;/);
  assert.match(host('ws.rs'), /history_view\(&st, &scope, id, opt\("branch"\), opt\("before"\)\)/);
  assert.match(host('history.rs'), /pub async fn log_from\(pool: &SqlitePool, owner: &str, entry: &str, start: Option<Commit>, limit: i64\) -> Vec<Commit>/);
  assert.match(src('src/generated/protocol.js'), /snb\.history[^\n]*before\?/, 'the protocol says so');
  const s = src('src/services/server/projectHistory.js');
  assert.match(s, /export const loadHistory = \(server, id, branch = null, before = null\) => conn\(server\)\.request\('snb\.history', pick\(\{ server: server\.id, id, branch, before \}\)\);/);
  const h = src('src/screens/notebook/ProjectHistoryScreen.js');
  // Round 173: the server as it is now (serverNow.current).
  assert.match(h, /loadHistory\((?:server|serverNow\.current), entryId, branch === 'main' \? null : branch, last\.id\)/);
  assert.match(h, /commits: \[\.\.\.d\.commits, \.\.\.\(r\?\.commits \|\| \[\]\)\.filter\(x => !d\.commits\.some\(y => y\.id === x\.id\)\)\], more: !!r\?\.more/, 'appended once each');
  assert.match(h, /if \(mine === seq\.current\) setData/, 'a page for a branch left meanwhile is dropped');
  assert.match(h, /\{!!data\?\.more && \(/);
  ok('history a page at a time — "Show earlier changes" goes on from the last one shown');
}

{
  const keys = ['history.since.title', 'history.since.subtitle', 'history.since.lead', 'history.since.open', 'history.since.none', 'history.older'];
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  for (const lang of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const dir = `${root}/src/i18n/locales/${lang}`;
    const all = {};
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) all[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    for (const k of keys) assert.equal(typeof get(all, k), 'string', `${lang}: ${k}`);
    assert.match(get(all, 'history.since.title'), /\{\{what\}\}/, lang);
    assert.match(get(all, 'history.since.subtitle'), /\{\{when\}\}/, lang);
  }
  ok('the new texts in all 11 languages');
}
