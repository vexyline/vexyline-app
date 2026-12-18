import assert from 'node:assert/strict';
import { initDB, getDB } from '../../src/db/db.js';
import { runMigrations, MIGRATIONS } from '../../src/db/migrations.js';
import { queued, transaction } from '../../src/db/queue.js';
import { insertMessage, recentTurns } from '../../src/db/messages.js';
import { saveSnapshot, snapshotForMessage, addMemory, listMemory, resolvePointers } from '../../src/db/snapshots.js';
import { seedAppDocs, search, knowledgeScopeFor, reconcileArtifacts, ingestText, removeDocument } from '../../src/services/rag/index.js';
import { reconcileCorpus } from '../../src/services/rag/ingest.js';
import { knowledgeQuery } from '../../src/services/context/contextManager.js';
import { VEXY_DOCS } from '../../src/generated/vexyDocs.js';

const ok = (m) => console.log('  ✓', m);

// ── migrations
const db = await initDB();
let v = await db.getFirstAsync('PRAGMA user_version');
assert.equal(v.user_version, MIGRATIONS.length); ok(`fresh install reaches v${v.user_version}`);
const again = await runMigrations(db);
assert.equal(again.from, again.to); ok('re-running the ladder is a no-op');
for (const [t, c] of [['assistant_memory','track'],['assistant_memory','user_id'],['context_snapshots','rules_version'],['context_snapshots','attempts'],['rag_chunks','embed_model']]) {
  const cols = (await db.getAllAsync(`PRAGMA table_info(${t})`)).map(x => x.name);
  assert(cols.includes(c), `${t}.${c}`);
}
ok('every column the runtime used to patch in is in the baseline');

// ── queue isolation: a failing transaction must not take an unrelated write with it
const tx = transaction(async (d) => {
  await d.runAsync("INSERT INTO jobs (id, kind, status) VALUES ('j1','ingest','running')");
  await d.runAsync("INSERT INTO jobs (id, kind, status) VALUES ('j2','ingest','running')");
  throw new Error('boom');
}).catch(e => e.message);
const unrelated = insertMessage({ id: 'm_iso', roomId: 'r0', role: 'user', originalText: 'I must survive' });
assert.equal(await tx, 'boom'); await unrelated;
const survived = await queued(d => d.getFirstAsync("SELECT id FROM messages WHERE id = 'm_iso'"));
const jobs = await queued(d => d.getFirstAsync('SELECT COUNT(*) n FROM jobs'));
assert.equal(survived?.id, 'm_iso'); assert.equal(jobs.n, 0);
ok('rollback removes only its own rows; a write issued meanwhile survives');

// ── memory + snapshots through the shared queue
await addMemory({ assistantId: 'a1', userId: 'u1', track: 'languages', text: 'Speaks Spanish' });
const mem = await listMemory('a1', { userId: 'u1' });
assert.equal(mem[0].track, 'languages'); ok('assistant_memory.track works (the old collision)');

// ── manual → index
const r1 = await seedAppDocs();
assert.equal(r1.pages, VEXY_DOCS.length); assert.equal(r1.changed, VEXY_DOCS.length);
const n = await queued(d => d.getFirstAsync('SELECT (SELECT COUNT(*) FROM rag_chunks) c, (SELECT COUNT(*) FROM rag_fts) f'));
assert.equal(n.c, n.f); ok(`manual indexed: ${r1.pages} pages, ${n.c} chunks, FTS rows = chunk rows`);
const r2 = await seedAppDocs();
assert.equal(r2.changed, 0); ok('second launch: every page skipped by hash');

// FTS stays in sync on delete (trigger)
await ingestText({ id: 'tmp', title: 'Zebra crossings', text: '# Zebra\n\nZebras cross the savanna.', corpus: 'user', roomId: 'r9' });
assert.equal((await search('zebra savanna', { scope: { roomId: 'r9' } })).length, 1);
await removeDocument('tmp');
assert.equal((await search('zebra savanna', { scope: { roomId: 'r9' } })).length, 0);
const n2 = await queued(d => d.getFirstAsync('SELECT (SELECT COUNT(*) FROM rag_chunks) c, (SELECT COUNT(*) FROM rag_fts) f'));
assert.equal(n2.c, n2.f); ok('deleting a document deletes its keyword index rows in the same transaction');

// removed pages leave the index
await ingestText({ id: 'app:ghost', title: 'Old page', text: '# Old\n\nThis page was deleted.', corpus: 'app_docs' });
await reconcileCorpus('app_docs', VEXY_DOCS.map(d => `app:${d.id}`));
assert.equal((await queued(d => d.getFirstAsync("SELECT COUNT(*) n FROM rag_documents WHERE id='app:ghost'"))).n, 0);
ok('a page deleted from docs/vexy is removed from the index');

// ── retrieval quality on the real manual, with Vexy's scope
const vexy = { id: 'assistant_brand', knowledge: { useOwnArtifacts: true, corpora: ['app_docs'] } };
const scope = knowledgeScopeFor(vexy);
const top = async (q) => (await search(q, { scope, limit: 3 })).map(h => `${h.title} › ${h.heading || ''}`);
const cases = [
  ['How do I add my Anthropic API key?', /providers/i],
  ['where are my api keys stored', /keys are kept|privacy|providers/i],
  ['the assistant says model not found', /troubleshooting/i],
  ['how do I delete an on-device model', /models on this device/i],
  ['make vexy use claude instead of the phone', /providers|assistants/i],
  ['what does context budget mean in message info', /message info/i],
  ['how do I attach a pdf to a conversation', /documents|conversations|rooms/i],
  ['my scanned pdf is not searched', /documents|troubleshooting/i],
  ['where can I see the notes the assistant keeps about me', /notes about you/i],
  ['how do I cancel a reply that is still being written', /conversations|rooms|notebook|library/i],
  ['the assistant design says needs a look', /assistants/i],
  ['how does the assistant decide to search the internet', /web search/i],
  ['how do I add brave search', /web search|providers/i],
  ['can I listen to the podcast script while the audio is still being generated', /long documents/i],
  ['use a different model for one assistant', /assistants/i],
  ['how do I add a fallback model if the first one fails', /assistants/i],
  ['set up a proxy so providers do not see my ip', /proxies/i],
  ['what does the warning triangle on a reply mean', /message info/i],
  ['search spanish wikipedia', /web search/i],
  ['why is the english part of the message not read aloud', /voices and languages/i],
  ['how do I find a spanish voice', /voices and languages|models on this device/i],
  ['provider says request too large', /message info/i],
  ['can the assistant see a photo I send', /photos/i],
  ['which model looks at my pictures', /photos/i],
  ['how do I zoom into a photo', /photos/i],
  ['find a notebook entry by a word inside it', /notebook|library/i],
  ['translation provider is not used', /translation/i],
  ['how do I copy part of a message', /conversations|rooms/i],
  ['add an assistant to an existing conversation', /conversations|rooms/i],
  ['do my assistants share what they know about me', /notes about you/i],
  ['which languages is this conversation translating', /translation/i],
  // Both are right: Providers explains the cost, Message info shows the count.
  ['how many tokens did a reply use', /message info|providers/i],
  ['what is it doing before the answer appears', /conversations|rooms|message info/i],
  ['ask an assistant something without posting it to the chat', /conversations|rooms/i],
  ['why could it not read a reddit page', /web search/i],
  ['hide the participants row', /conversations|rooms/i],
  ['undo a change an assistant made to a document', /notebook|library/i],
  ['select text across several lines', /conversations|rooms|notebook|library/i],
  ['what do you remember about me', /context card/i],
  ['save facts from a document into context', /context card/i],
  ['ask another assistant in the same conversation', /conversations|rooms/i],
  ['paste a very long text', /conversations|rooms/i],
  ['upload a zip of my project and ask about the code', /projects and maps/i],
  ['can the assistant edit a file in my project', /projects and maps/i],
  ['who calls this function in my project', /projects and maps/i],
  ['why is the reply slow, is it the provider', /message info|diagnostics/i],
  ['write relations in my notes', /projects and maps/i],
  ['the voice does not pause between lines', /voices and languages/i],
  ['let an assistant run commands on my computer', /commands on your computer|running commands/i],
  ['stop other assistants from seeing a notebook entry', /notebook|library/i],
  ['forward a document to another assistant', /notebook|library/i],
  ['the research was stopped, is what it read lost', /conversations|rooms|web search/i],
];
for (const [q, re] of cases) {
  const t = await top(q);
  assert(t.length && re.test(t[0]), `${q} → ${JSON.stringify(t)}`);
  console.log(`  ✓ "${q}"\n      → ${t[0]}`);
}
const off = await search('translate hello into spanish for me', { scope, limit: 6 });
console.log(`  · off-topic "translate hello into spanish" → ${off.length} hit(s): ${off.map(h => h.heading).join(' | ')}`);
assert.deepEqual(await search('anything', { scope: {} }), []); ok('empty scope returns nothing');

// follow-up query construction
const q = knowledgeQuery([{ originalText: 'and for one assistant only?' }],
  [{ role: 'assistant', originalText: '...' }, { role: 'user', originalText: 'How do I use a provider for replies?' }]);
assert.match(q, /provider for replies/); const fu = await top(q);
console.log(`  ✓ follow-up "and for one assistant only?" → ${fu[0]}`);

// ── artifacts reconcile
await reconcileArtifacts([{ id: 'x1', title: 'Spanish verbs', content: 'Ser and estar both mean to be.', assistantId: 'assistant_brand' }]);
assert.equal((await search('ser estar', { scope })).length > 0, true);
await reconcileArtifacts([]);
assert.equal((await search('ser estar', { scope })).length, 0);
ok('notebook reconcile: added artifact searchable, removed one gone');

// ── history seed skips failed turns
await insertMessage({ id: 'u1', roomId: 'R', role: 'user', originalText: 'hi', seq: 1 });
await insertMessage({ id: 'a1', roomId: 'R', role: 'assistant', originalText: 'hello!', seq: 2 });
await insertMessage({ id: 'u2', roomId: 'R', role: 'user', originalText: 'second', seq: 3 });
await insertMessage({ id: 'a2', roomId: 'R', role: 'assistant', originalText: 'The API key was rejected.', seq: 4 });
await saveSnapshot({ id: 's1', messageId: 'a1', connectionId: 'conn', provider: 'anthropic', attempts: [] });
await saveSnapshot({ id: 's2', messageId: 'a2', error: 'HTTP 401', attempts: [{ connectionId: 'conn', error: 'HTTP 401' }] });
await insertMessage({ id: 'u3', roomId: 'R', role: 'user', originalText: 'current', seq: 5 });
const hist = await recentTurns('R', { exclude: ['u3'] });
assert.deepEqual(hist.map(h => h.id), ['u2', 'a1', 'u1']);
ok('seeded history is newest-first and leaves out the failed reply');
const s2 = await snapshotForMessage('a2');
assert.equal(s2.attempts[0].error, 'HTTP 401'); ok('snapshot attempts round-trip');
const pts = await resolvePointers({ chunkIds: [`app:providers#0`, 'gone#1'] });
assert.equal(pts.chunks[1].missing, true); assert(pts.chunks[0].title); ok('resolvePointers works against the new rag_chunks');
// ── Every translation call carries its English fallback ────────────────────
// (A missing translation then shows English, never a raw key like
// "notebook.search". Translations for every language come later.)
{
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = path.join(process.cwd(), 'src');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return e.name === 'generated' || e.name === 'i18n' ? [] : walk(p);
    return p.endsWith('.js') ? [p] : [];
  });
  const bare = [];
  let calls = 0;
  for (const f of walk(root)) {
    const src = fs.readFileSync(f, 'utf8');
    calls += (src.match(/\b(?:tr|t)\('[a-zA-Z][\w.]+'/g) || []).length;
    for (const m of src.matchAll(/\b(?:tr|t)\('([a-zA-Z][\w.]+)'\)/g)) bare.push(`${m[1]} (${path.relative(root, f)})`);
  }
  assert.deepEqual(bare, [], 'translation calls without an English fallback (they would show raw keys)');
  console.log(`  ✓ i18n: all ${calls} translation calls carry an English fallback`);
}

// ── Persisted state stays small: long Notebook text lives in files ────────
{
  const { saveNotebook, loadNotebook, INLINE_MAX } = await import('../../src/store/notebookFiles.js');
  const long = 'Long document. '.repeat(1000);
  const state = { artifacts: [
    { id: 'big1', title: 'Big', content: long, preview: 'Long document.' },
    { id: 'small1', title: 'Small', content: 'short text' },
  ] };
  const saved = saveNotebook(state);
  assert(saved.artifacts[0].content.__file, 'long text is written to a file');
  assert.equal(saved.artifacts[0].content.len, long.length);
  assert.equal(saved.artifacts[1].content, 'short text', 'short text stays inline');
  assert(JSON.stringify(saved).length < 1000, `the persisted row is small (${JSON.stringify(saved).length} chars instead of ${long.length}+)`);
  const loaded = loadNotebook(saved);
  assert.equal(loaded.artifacts[0].content, long, 'and comes back intact');
  const missing = loadNotebook({ artifacts: [{ id: 'gone', preview: 'Preview', content: { __file: 'file:///nope/gone.txt', len: 9999 } }] });
  assert.equal(missing.artifacts[0].content, 'Preview');
  assert.equal(missing.artifacts[0].contentMissing, true);
  console.log(`  ✓ persisted state: Notebook text over ${INLINE_MAX} chars goes to files (row ${JSON.stringify(saved).length} chars), comes back intact; a missing file keeps the preview`);
}

// ── One translation resolver: the English fallback always wins over junk ─
{
  const { makeT } = await import('../../src/i18n/safeT.js');
  const table = { 'notebook.search': 'Buscar', 'assistant.create': { title: 'x' }, 'room.count': '{{n}} mensajes' };
  const raw = (key, opts) => {
    const v = table[key];
    if (v === undefined) return `[missing "es.${key}" translation]`;
    return typeof v === 'string' && opts ? v.replace('{{n}}', opts.n) : v;
  };
  const t = makeT(raw);
  assert.equal(t('notebook.search', 'Search'), 'Buscar', 'translated when present');
  assert.equal(t('notebook.noMatches', 'Nothing matches your search.'), 'Nothing matches your search.', 'missing → the English fallback (it was "[missing …]" or the raw key)');
  assert.equal(t('assistant.create', 'Create'), 'Create', 'a namespace object never reaches a <Text>');
  assert.equal(t('room.count', '{{n}} messages', { n: 3 }), '3 mensajes');
  assert.equal(t('room.other', '{{n}} messages', { n: 3 }), '3 messages', 'the fallback is interpolated too');
  assert.equal(t('room.count', { n: 5 }), '5 mensajes', 'the older (key, opts) form still works');
  assert.equal(t('notebook.noMatches'), 'No matches', 'no fallback: a readable phrase, never a dotted key');
  console.log('  ✓ i18n: one resolver — translation if present, else the English fallback (interpolated); never a raw key or [missing …]');
}

// ── Workspaces: the change journal (undo, checkpoints) ─────────────────────
{
  const j = await import('../../src/services/workspace/journal.js');
  const st = await import('../../src/services/workspace/storage.js');
  const W = 'ws_journal_test';
  st.writeFile(W, 'app.py', 'v1');
  const cs1 = j.newChangeSet();
  await j.writeTracked(W, 'app.py', 'v2', { changeSet: cs1, label: 'Assistant: edits', actor: 'A' });
  await j.writeTracked(W, 'new.py', 'hello', { changeSet: cs1, label: 'Assistant: edits', actor: 'A' });
  await j.checkpoint(W, 'before-refactor');
  await new Promise(r => setTimeout(r, 5));
  const cs2 = j.newChangeSet();
  await j.writeTracked(W, 'app.py', 'v3', { changeSet: cs2, label: 'refactor' });
  const h = await j.history(W);
  assert.equal(h[0].changeSet, cs2);
  assert(h.some(c => c.checkpoint && c.label === 'before-refactor'));
  assert.deepEqual(h.find(c => c.changeSet === cs1).files.sort(), ['+ new.py (+1 −0)', '~ app.py (+1 −1)']);

  // undo → redo → restore ends at the checkpoint
  const u = await j.undoChangeSet(W, cs2);
  assert.equal(u.ok, true);
  assert.equal(await st.readFile(W, 'app.py'), 'v2', 'undo restores the whole change set');
  const redo = await j.undoChangeSet(W, u.undoSet);
  assert.equal(await st.readFile(W, 'app.py'), 'v3', 'undoing the undo = redo');
  void redo;
  const back = await j.restoreCheckpoint(W, 'before-refactor');
  assert.equal(back.ok, true);
  assert.equal(await st.readFile(W, 'app.py'), 'v2', 'edit → undo → redo → restore = the checkpoint state');

  // a file changed since is never overwritten by an undo
  st.writeFile(W, 'new.py', 'hand-edited later');
  const u2 = await j.undoChangeSet(W, cs1);
  assert.equal(await st.readFile(W, 'new.py'), 'hand-edited later', 'newer work is left alone');
  assert(u2.refused.some(x => /new\.py \(changed since\)/.test(x)));
  assert.equal(await st.readFile(W, 'app.py'), 'v1', 'the untouched file in the same set is restored');
  console.log('  ✓ journal: change sets, undo / redo, checkpoint restore (incl. after redo), newer work never overwritten');

  // ── revisions, stale edits, retries, diffs, undo preview, freshness ──
  const W2 = 'ws_journal_rev';
  const before = new Date(Date.now() - 1000).toISOString();
  const a = await j.writeTracked(W2, 'store.py', 'line one\nline two\nline three', { label: 'start' });
  assert.equal(a.changed, true);
  assert.equal(a.previous, 'none');
  assert.match(a.revision, /^r_[0-9a-f]{12}$/);
  assert.equal(a.revision, j.revisionOf('line one\nline two\nline three'));
  const stale = await j.writeTracked(W2, 'store.py', 'theirs', { baseRevision: 'r_000000000000' });
  assert.equal(stale.conflict, true, 'an edit based on an old revision is refused');
  assert.equal(await st.readFile(W2, 'store.py'), 'line one\nline two\nline three', '— and nothing was written');
  const ok1 = await j.writeTracked(W2, 'store.py', 'line one\nline 2\nline three\nline four', { baseRevision: a.revision, requestId: 'req-1', label: 'edit' });
  assert.equal(ok1.changed, true);
  assert.deepEqual([ok1.added, ok1.removed], [2, 1]);
  const again = await j.writeTracked(W2, 'store.py', 'line one\nline 2\nline three\nline four', { requestId: 'req-1' });
  assert.equal(again.replayed, true, 'a retry with the same request id is not a second change');
  assert.equal(again.changeSet, ok1.changeSet);
  const sets = await j.history(W2);
  assert.equal(sets.length, 2, 'two change sets, not three');
  assert.deepEqual(sets[0].files, ['~ store.py (+2 −1)']);
  const diff = await j.changeDiff(W2, ok1.changeSet, 'store.py');
  assert.match(diff, /^--- a\/store\.py\n\+\+\+ b\/store\.py\n@@ /);
  assert.match(diff, /\n-line two\n\+line 2\n/);
  assert.match(diff, /\n\+line four/);
  await j.writeTracked(W2, 'other.py', 'x = 1', { label: 'later' });
  const pv = await j.previewUndo(W2, ok1.changeSet);
  assert.equal(pv.ok, true);
  assert.deepEqual(pv.restore.map(x => x.path), ['store.py']);
  assert.deepEqual(pv.untouched, ['other.py'], 'the preview names files a later change set touched (left alone)');
  assert.equal(await st.readFile(W2, 'store.py'), 'line one\nline 2\nline three\nline four', 'a preview changes nothing');
  st.writeFile(W2, 'store.py', 'edited by hand');
  assert.match((await j.previewUndo(W2, ok1.changeSet)).refuse[0].why, /changed since/);
  const fr = await j.changesSince(W2, before);
  assert.equal(fr.changes, 3);
  assert.equal(fr.files, 2);
  assert.equal((await j.changesSince(W2, new Date(Date.now() + 60000).toISOString())).changes, 0);
  const tt = await import('../../src/services/workspace/toolText.js');
  assert.match(tt.writeResult({ id: 'ws_x', name: 'X' }, 'a.py', { conflict: true, revision: 'r_abc' }), /^NOT written: a\.py in X \(workspace_id=ws_x\).*now r_abc\. Nothing was changed/);
  assert.match(tt.writeResult({ id: 'ws_x', name: 'X' }, 'a.py', ok1), /revision r_[0-9a-f]+ → r_[0-9a-f]+ · change set cs_\w+ · \+2 −1 lines/);
  assert.match(tt.sandboxTiming({ ms: 6650, startupMs: 6400, execMs: 12 }), /start-up 6400 ms \(Python loading.*run 12 ms/);
  assert.equal(tt.ageOf(new Date(Date.now() - 3 * 86400000).toISOString()), '3d ago');
  console.log('  ✓ journal: revisions; a stale edit is refused untouched; a retried request is one change; +/− line counts; per-file diff; undo preview; freshness since a map');

  // Sync plan: upload what differs; delete ONLY files the phone put there before
  const { planPush } = await import('../../src/services/workspace/sync.js');
  const plan = planPush({ 'a.py': 'h1', 'b.py': 'h2' }, { 'a.py': 'h1', 'b.py': 'OLD', 'gone.py': 'x', 'build/out.bin': 'y' }, { 'a.py': 'h1', 'gone.py': 'x' });
  assert.deepEqual(plan.upload, ['b.py']);
  assert.deepEqual(plan.remove, ['gone.py'], 'build output / files made on the machine are never deleted');
  assert.equal(plan.same, 1);
  console.log('  ✓ sync plan: uploads only what differs; deletes only files the phone put there and has since removed');
  const { planBoth } = await import('../../src/services/workspace/sync.js');
  // The machine made new.py and changed a.py; the phone changed b.py; both changed c.py; build output stays there.
  const both = planBoth(
    { 'a.py': 'h1', 'b.py': 'B2', 'c.py': 'C-phone' },
    { 'a.py': 'A2', 'b.py': 'B1', 'c.py': 'C-machine', 'new.py': 'n', 'node_modules/x.js': 'z', 'target/app': 'bin' },
    { 'a.py': 'h1', 'b.py': 'B1', 'c.py': 'C0' },
  );
  assert.deepEqual(both.pull, ['a.py', 'new.py']);
  assert.deepEqual(both.conflicts, ['c.py']);
  // An empty phone workspace gets everything the machine made.
  assert.deepEqual(planBoth({}, { 'src/main.rs': 'm', 'Cargo.toml': 't' }, {}).pull, ['Cargo.toml', 'src/main.rs']);
  console.log('  ✓ two-way sync: work done on the machine comes back; both-sides changes kept as .machine copies');
}

// ── Workflows: format, triggers, variables, routine approval, engine + sandbox ─
{
  const wf = await import('../../src/services/workflows/workflow.js');
  const md = [
    '# Test and deploy', 'Machine: arch', 'Workspace: demo', 'Trigger: every 6h', '',
    '## 1. Push', '> action: sync push',
    '## 2. Tests', '> timeout: 300', '> on failure: retry 2', '```sh', 'pytest -q', '```',
    '## 3. Count', '> on failure: continue', '```python', 'print(1+1)', '```',
    '## 4. Report', '```js', 'console.log("prev was " + "{{prev.stdout}}")', '```',
  ].join('\n');
  const w = wf.parseWorkflow(md);
  assert.deepEqual(w.steps.map(s2 => s2.kind + ':' + (s2.lang || s2.direction)), ['sync:push', 'code:sh', 'code:python', 'code:js']);
  assert.equal(w.steps[1].retries, 2);
  assert.equal(w.steps[1].timeout, 300);
  assert.equal(w.steps[2].onFailure, 'continue');
  assert.equal(w.trigger.kind, 'every');
  assert.equal(w.trigger.ms, 6 * 3600e3);
  assert.equal(wf.isDue(w.trigger, new Date(Date.now() - 7 * 3600e3).toISOString()), true);
  assert.equal(wf.isDue(w.trigger, new Date(Date.now() - 3600e3).toISOString()), false);
  const daily = wf.parseTrigger('daily 09:00');
  const nine = new Date(2026, 8, 25, 9, 30).getTime();
  assert.equal(wf.isDue(daily, new Date(2026, 8, 24, 9, 1).toISOString(), nine), true);
  assert.equal(wf.isDue(daily, new Date(2026, 8, 25, 9, 1).toISOString(), nine), false, 'once a day');
  assert.equal(wf.fillVars('echo {{prev.stdout}} {{steps.1.exit}}', [{ stdout: 'first\n', exit: 0 }, { stdout: 'second', exit: 3 }]), 'echo second 0');
  const back = wf.parseWorkflow(wf.workflowMarkdown({ title: 'T', machine: 'arch', trigger: 'after sync', steps: [{ name: 'a', lang: 'python', command: 'print(1)', retries: 1 }, { name: 's', action: 'sync push' }] }));
  assert.deepEqual([back.trigger.kind, back.steps[0].lang, back.steps[0].retries, back.steps[1].kind], ['afterSync', 'python', 1, 'sync']);
  console.log('  ✓ workflow format: steps (sync / sh / python / js), options, triggers (every / daily / after sync), variables, round-trip');

  // The engine through the sandbox PROTOCOL (a stand-in host evaluates the js
  // like the WebView page does), and routine approval pinned to the text.
  const sb = await import('../../src/services/exec/sandbox.js');
  sb.attachSandboxHost({
    reset() {},
    post(raw) {
      const m = JSON.parse(raw);
      const out = [];
      const con = { log: (...a) => out.push(a.join(' ')) };
      Promise.resolve().then(async () => {
        try {
          const fn = new (Object.getPrototypeOf(async function () {}).constructor)('console', 'files', m.code);
          await fn(con, m.files || {});
          sb.onSandboxMessage(JSON.stringify({ id: m.id, exit: 0, stdout: out.join('\n'), stderr: '' }));
        } catch (e) {
          sb.onSandboxMessage(JSON.stringify({ id: m.id, exit: 1, stdout: out.join('\n'), stderr: String(e.message) }));
        }
      });
    },
  });
  sb.onSandboxMessage(JSON.stringify({ ready: true }));   // the page's handshake
  const eng = await import('../../src/services/workflows/engine.js');
  const flow = { id: 'wf1', type: 'workflow', content: ['# Local', '', '## 1. Sum', '```js', 'console.log(2+3)', '```', '## 2. Use it', '```js', 'console.log("got {{prev.stdout}}")', '```', '## 3. Break', '```js', 'throw new Error("boom")', '```', '## 4. Never', '```js', 'console.log("unreachable")', '```'].join('\n') };
  const r = await eng.runWorkflow(flow, { trigger: 'manual' });
  assert.equal(r.status, 'failed');
  assert.deepEqual(r.steps.map(x => x.exit), [0, 0, 1], 'stops at the failing step');
  assert.equal(r.steps[1].stdout, 'got 5', 'a step sees the previous step\'s output');
  assert.match(r.summary, /step 3 failed/);
  const runs = await eng.recentRuns('wf1');
  assert.equal(runs[0].steps.length, 3, 'the run and its steps are recorded');
  assert.equal(runs[0].status, 'failed');
  const continuation = await (await import('../../src/db/continuation.js')).getContinuation('workflow:wf1');
  assert.equal(continuation.currentStep, 2, 'failed execution leaves the failing step as the resume point');
  const resumed = await eng.runWorkflow(flow, { trigger: 'manual', resume: true });
  assert.equal(resumed.steps.length, 1, 'resume starts at the saved failing step and stops there again');

  // Routine: runs only while the approval matches the CURRENT text.
  const approved = { ...flow, routine: { enabled: true, approvedHash: eng.workflowHash(flow.content) } };
  const changed = { ...approved, content: `${flow.content}\n## 5. Sneaky\n\`\`\`js\nconsole.log(1)\n\`\`\`` };
  const refused = await eng.runWorkflow(changed, { trigger: 'routine' });
  assert.equal(refused.status, 'refused', 'a routine whose steps changed does NOT run');
  assert.match(refused.summary, /approve it again/);
  const ranAgain = await eng.runWorkflow(approved, { trigger: 'routine' });
  assert.notEqual(ranAgain.status, 'refused', 'the approved text runs by itself');
  // Inputs: declared at the top, asked between steps, kept across a pause.
  const withInputs = { id: 'wf_in', type: 'workflow', content: [
    '# Greet', 'Input: name — Who to greet', 'Input: times (number) = 2', '',
    '## 1. Hello', '```js', 'console.log(`hello ${INPUTS.name} x${INPUTS.times}`)', '```',
    '## 2. Confirm', '> ask: go (yes|no) — Continue?', '```js', 'console.log("answer {{inputs.go}} for {{inputs.name}}")', '```',
  ].join('\n') };
  const needs = await eng.runWorkflow(withInputs, { trigger: 'manual' });
  assert.equal(needs.status, 'needs_input', 'a required input with no default: not started');
  assert.deepEqual(needs.inputs.map(d => d.name), ['name']);
  const paused = await eng.runWorkflow(withInputs, { trigger: 'manual', inputs: { name: 'Ana' } });
  assert.equal(paused.status, 'waiting', 'the step that asks pauses the run');
  assert.equal(paused.steps[0].stdout, 'hello Ana x2', 'inputs reach the code (default used for times)');
  assert.equal(paused.awaiting.name, 'go');
  const cont = await (await import('../../src/db/continuation.js')).getContinuation('workflow:wf_in');
  assert.equal(cont.meta.awaiting.label, 'Continue?', 'the question is kept for the panel');
  const bad = await eng.runWorkflow(withInputs, { trigger: 'manual', resume: true, inputs: { go: 'maybe' } });
  assert.equal(bad.status, 'waiting', 'an answer outside the choices is not accepted');
  const done = await eng.runWorkflow(withInputs, { trigger: 'manual', resume: true, inputs: { go: 'yes' } });
  assert.equal(done.status, 'ok');
  assert.equal(done.steps[0].stdout, 'answer yes for Ana', 'resumed at the asking step, earlier answers kept');
  console.log('  ✓ workflow inputs: required ones stop the start, defaults fill, a step that asks pauses, resume keeps answers');

  // The verification report: a question with a DEFAULT still pauses; a value
  // passed at start does not answer it; the answer stays apart from the
  // earlier step's output, which is still there after resuming.
  const inter = { id: 'wf_inter', type: 'workflow', content: [
    '# Intermediary', 'Input: starting_value = alpha', '',
    '## 1. Prepare', '```js', 'console.log(`prepared:${INPUTS.starting_value}`)', '```',
    '## 2. Combine', '> ask: intermediary = suggested — A value in between', '```js', 'console.log("earlier={{prev.stdout}} intermediary={{inputs.intermediary}}")', '```',
  ].join('\n') };
  const p1 = await eng.runWorkflow(inter, { trigger: 'manual', inputs: { intermediary: 'sneaky' } });
  assert.equal(p1.status, 'waiting', 'a question with a default pauses (the default only pre-fills)');
  assert.equal(p1.steps.length, 1, 'step 2 did not run before the answer');
  const contI = await (await import('../../src/db/continuation.js')).getContinuation('workflow:wf_inter');
  assert.equal(contI.meta.awaiting.default, 'suggested', 'the form is pre-filled with the default');
  const badNum = { id: 'wf_num', type: 'workflow', content: ['# N', '', '## 1. A', '> ask: n (number) — How many?', '```js', 'console.log(Number("{{inputs.n}}") * 2)', '```'].join('\n') };
  await eng.runWorkflow(badNum, { trigger: 'manual' });
  const notNum = await eng.runWorkflow(badNum, { trigger: 'manual', resume: true, inputs: { n: 'abc' } });
  assert.equal(notNum.status, 'waiting');
  assert.match(notNum.awaiting.error, /not a number/, 'an invalid answer says why');
  const p2 = await eng.runWorkflow(inter, { trigger: 'manual', resume: true, inputs: { intermediary: 'beta' } });
  assert.equal(p2.status, 'ok');
  assert.equal(p2.steps.length, 1, 'resuming does not run the finished step again');
  assert.equal(p2.steps[0].stdout, 'earlier=prepared:alpha intermediary=beta', 'the answer and the earlier output are separate — and the earlier output survives the pause');
  const recI = (await eng.recentRuns('wf_inter'))[0].steps[0];
  const uses = JSON.parse(recI.uses);
  assert.deepEqual(uses.map(u => [u.name, u.from]), [['intermediary', 'answer'], ['step 1 stdout', 'step']], 'the record says what the step used and from where');

  // A machine that is not there: nothing runs, the run says so (no silent switch to the sandbox).
  const onMachine = { id: 'wf_m', type: 'workflow', content: ['# M', 'Machine: nowhere', '', '## 1. Shell', '```sh', 'echo hi', '```', '## 2. Local', '```js', 'console.log(1)', '```'].join('\n') };
  const um = await eng.runWorkflow(onMachine, { trigger: 'manual' });
  assert.equal(um.status, 'unreachable');
  assert.equal(um.steps.length, 0, 'not even the sandbox step ran');
  assert.match(um.summary, /No machine called "nowhere"/);
  const here = await eng.runWorkflow(onMachine, { trigger: 'manual', override: { local: true } });
  assert.equal(here.status, 'ok', '"Run here instead" (the user\'s choice) runs the sandbox steps');
  assert.equal(here.steps[0].where, 'skipped');

  // Cancel: a stopped run says cancelled and keeps its resume point.
  const ctl = new AbortController(); ctl.abort();
  const cancelled = await eng.runWorkflow(flow, { trigger: 'manual', signal: ctl.signal });
  assert.equal(cancelled.status, 'cancelled');
  console.log('  ✓ workflows (verification report): questions always pause, answers kept apart from outputs, outputs survive resume, step records show their sources, unreachable machines stop the run, cancel');

  sb.detachSandboxHost();
  console.log('  ✓ engine: steps through the sandbox protocol, outputs feed later steps, stop on failure, runs recorded; a routine runs only while its approval matches the text');
}

// ── Optimization: translation cache on disk; manual seeding skipped when unchanged ─
{
  const tc = await import('../../src/db/translationCache.js');
  await tc.putCached('h-plain', { translatedText: 'hola', sourceLang: 'en', targetLang: 'es', source: 'mlkit' });
  const hit = await tc.getCached(['h-variant-missing', 'h-plain']);
  assert.equal(hit?.translatedText, 'hola', 'found on disk (falls back to the plain key)');
  assert.equal(hit.hash, 'h-plain');
  assert.equal(await tc.getCached(['nope']), null);
  for (let i = 0; i < 205; i += 1) await tc.putCached(`bulk-${i}`, { translatedText: `t${i}` });
  console.log('  ✓ translation cache: one row per translation on disk, found across keys, pruning runs without error');

  const appDocs = await import('../../src/services/rag/appDocs.js');
  // A genuinely fresh start (the manual-search tests above already seeded it).
  const { File: F, Paths: P } = await import('expo-file-system');
  const marker = new F(P.document, 'vexy-docs.seeded');
  if (marker.exists) marker.delete();
  const first = await appDocs.seedAppDocs();
  assert(!first.skipped, 'the first start seeds the manual');
  const again = await appDocs.seedAppDocs();
  assert.equal(again.skipped, true, 'an unchanged manual is NOT re-checked page by page at every start');
  console.log(`  ✓ manual: seeded once (${first.pages} pages), then skipped at startup while unchanged (the 64 KB manual isn't even loaded)`);
}

// ── Sandbox: queued until the page is ready; cancel stops at once ───────────
{
  const sb = await import('../../src/services/exec/sandbox.js');
  const posted = [];
  sb.attachSandboxHost({ reset() {}, post(raw) { posted.push(JSON.parse(raw)); } });
  const early = sb.runInSandbox({ lang: 'js', code: 'console.log(1)', timeoutMs: 5000 });
  assert.equal(posted.length, 0, 'nothing is sent before the page says it is ready');
  sb.onSandboxMessage(JSON.stringify({ ready: true }));
  assert.equal(posted.length, 1, 'the queued script is sent on the handshake');
  sb.onSandboxMessage(JSON.stringify({ id: posted[0].id, exit: 0, stdout: '1' }));
  assert.equal((await early).stdout, '1');
  const ctl = new AbortController();
  const t0 = Date.now();
  const running = sb.runInSandbox({ lang: 'js', code: 'while(true){}', timeoutMs: 60000, signal: ctl.signal });
  setTimeout(() => ctl.abort(), 20);
  const r = await running;
  assert.equal(r.exit, 130);
  assert(Date.now() - t0 < 2000, 'cancel stops it at once, not after the 60 s timeout');
  sb.detachSandboxHost();
  console.log('  ✓ sandbox: scripts wait for the page\'s ready handshake (they were lost), and cancel stops a run at once');
}

// ── On-device embeddings: tagged per model, keyword-only until ready ───────
{
  const { configureAppState } = await import('../../src/services/appState.js');
  configureAppState({ getState: () => ({ ui: { localEmbedModel: 'all-minilm-l6-v2' }, connections: { connections: [], roles: {} } }), dispatch: () => {} });
  const emb = await import('../../src/services/rag/embed.js');
  const ex = await import('../../src/services/executorchService');   // same specifier as the app (the harness swaps it for its stub)
  const e = emb.currentEmbedder();
  assert.deepEqual([e.local, e.tag], [true, 'local:all-minilm-l6-v2'], 'its own tag — never mixed with other models\' vectors');
  await assert.rejects(emb.embedTexts(e, ['hello']), /local_embedder_not_ready/, 'not ready yet → retrieval stays keyword-only');
  ex.registerEmbed({ modelId: 'all-minilm-l6-v2', forward: async (t) => new Float32Array([t.length, 1, 0]) });
  ex.setEmbedStatus({ modelId: 'all-minilm-l6-v2', ready: true });
  const v = await emb.embedTexts(e, ['hello', 'hi']);
  assert.deepEqual(v, [[5, 1, 0], [2, 1, 0]]);
  ex.registerEmbed(null);
  configureAppState({ getState: () => ({ ui: {}, connections: { connections: [], roles: {} } }), dispatch: () => {} });
  console.log('  ✓ on-device embeddings: tag local:<model>, keyword-only until the model is ready, then vectors per text');
}

// ── Meaning-search index: included entries only; index now; re-index all ──
{
  const { configureAppState } = await import('../../src/services/appState.js');
  configureAppState({ getState: () => ({ ui: { localEmbedModel: 'all-minilm-l6-v2' }, connections: { connections: [], roles: {} } }), dispatch: () => {} });
  const ex = await import('../../src/services/executorchService');
  let calls = 0;
  ex.registerEmbed({ modelId: 'all-minilm-l6-v2', forward: async (t) => { calls += 1; return new Float32Array([t.length % 7, 1, 0]); } });
  ex.setEmbedStatus({ modelId: 'all-minilm-l6-v2', ready: true });
  const rag = await import('../../src/services/rag/index.js');
  const arts = [
    { id: 'ix1', type: 'report', title: 'Kept', content: 'Humboldt current and upwelling along the coast.' },
    { id: 'ix2', type: 'report', title: 'Left out', content: 'Private notes that should not be searched.', ragExcluded: true },
  ];
  const r = await rag.indexNow(arts);
  assert.equal(r.model, 'local:all-minilm-l6-v2');
  assert(r.embedded >= 1, 'Index now embeds with the on-device model');
  const hits = await rag.search('upwelling', { scope: { corpora: ['artifacts'] }, limit: 5 }).catch(() => []);
  void hits;
  const docs = await (await import('../../src/db/queue.js')).queued(db => db.getAllAsync("SELECT id FROM rag_documents WHERE corpus = 'artifacts'"));
  assert(docs.some(d => d.id === 'artifact:ix1'), 'the included entry is indexed');
  assert(!docs.some(d => d.id === 'artifact:ix2'), 'the left-out entry is NOT in the index');
  const before = calls;
  const again = await rag.reindexAll(arts);
  assert(calls > before && again.embedded >= 1, `Re-index everything embeds again from scratch, and says so — ${JSON.stringify({ again, before, calls })}`);
  ex.registerEmbed(null);
  configureAppState({ getState: () => ({ ui: {}, connections: { connections: [], roles: {} } }), dispatch: () => {} });
  console.log('  ✓ meaning-search index: left-out entries excluded, Index now embeds, Re-index everything starts over');
}

// ── Run overrides: here on the phone, or on a chosen machine ──────────────
{
  const { applyOverride } = await import('../../src/services/workflows/engine.js');
  const { parseWorkflow } = await import('../../src/services/workflows/workflow.js');
  const wf = parseWorkflow(['# Mixed', 'Machine: arch', '', '## 1. Push', '> action: sync push', '## 2. Test', '```sh', 'pytest', '```',
    '## 3. Report', '> target: arch', '```python', 'print(1)', '```', '## 4. Sum', '```js', 'console.log(2)', '```'].join('\n'));
  const local = applyOverride(wf, { local: true });
  assert.deepEqual(local.steps.map(x => (x.skip ? 'skip' : x.target || 'default')), ['skip', 'skip', 'sandbox', 'sandbox'],
    'on the phone: sync and shell steps skipped, python/js in the sandbox (even one aimed at a machine)');
  const other = applyOverride(wf, { machine: 'pc2' });
  assert.equal(other.machine, 'pc2');
  assert.equal(other.steps[2].target, 'pc2', 'a step aimed at a machine goes to the chosen one');
  console.log('  ✓ run overrides: "here on the phone" (machine-only steps skipped) and "on <machine>"');
}

// ── A message stuck "translating" settles when its room opens ────────────────
{
  const { messageStore } = await import('../../src/db/store.js');
  await messageStore.load('R_stuck');
  const old = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  messageStore.add('R_stuck', { id: 'm_old', clientMessageId: 'm_old', role: 'user', isOwn: true, originalText: 'hola', isTranslating: true, createdAt: old });
  messageStore.add('R_stuck', { id: 'm_new', clientMessageId: 'm_new', role: 'user', isOwn: true, originalText: 'hey', isTranslating: true, createdAt: new Date().toISOString() });
  await messageStore.load('R_stuck');   // re-entering the room
  const byId = Object.fromEntries(messageStore.snapshot('R_stuck').data.map(m => [m.id, m]));
  assert.equal(byId.m_old.isTranslating, false, 'stuck for minutes: settled on opening the room');
  assert.equal(byId.m_new.isTranslating, true, 'a translation in progress is left alone');
  console.log('  ✓ a message stuck "translating" stops spinning when its room opens; a live one is left alone');
}

console.log('\nALL DB/RAG TESTS PASSED');
