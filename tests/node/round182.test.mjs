/**
 * Round 182 — a long Library text lost on the web and in the desktop app: there a file over 32 KB comes
 * back into memory in the background at start (platform/web/file-system.js `hydrated`), while the saved
 * state is read at the same time. When the state won, store/notebookFiles.js could not read the entry's
 * text, showed its preview, marked it missing — and the next save kept only the preview: an assistant's
 * long document was gone. Now the entry keeps its file until its text is there (fillPending), the
 * Library's texts come back first, and the rest six at a time.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const FS = await import('expo-file-system');
  const NB = await import('../../src/store/notebookFiles.js');
  const long = 'A long document an assistant wrote. '.repeat(2000);
  const saved = NB.saveNotebook({ artifacts: [{ id: 'r182a', title: 'Long', preview: 'A long document…', content: long }] });
  assert.ok(saved.artifacts[0].content.__file, 'written to a file');
  // The file is there but not readable yet (still coming back, as on the web at start).
  const orig = FS.File.prototype.textSync;
  FS.File.prototype.textSync = function () { throw new Error('File does not exist'); };
  let loaded;
  try { loaded = NB.loadNotebook(saved); } finally { FS.File.prototype.textSync = orig; }
  const a = loaded.artifacts[0];
  assert.equal(a.content, 'A long document…', 'the preview shows meanwhile');
  assert.equal(a.contentMissing, undefined, 'not marked missing');
  assert.deepEqual(a.contentPending.ref, saved.artifacts[0].content);
  const again = NB.saveNotebook(loaded);
  assert.deepEqual(again.artifacts[0].content, saved.artifacts[0].content, 'saved again: the file, never the preview');
  assert.equal(again.artifacts[0].contentPending, undefined);
  // Its text arrives: put in.
  let state = { notebook: { artifacts: loaded.artifacts } };
  const patch = (p) => ({ payload: p });
  const dispatch = (act) => { state = { notebook: { artifacts: state.notebook.artifacts.map(x => (x.id === act.payload.id ? { ...x, ...act.payload } : x)) } }; };
  assert.equal(await NB.fillPending(() => state, dispatch, patch), 1);
  assert.equal(state.notebook.artifacts[0].content, long, 'the whole text is back');
  assert.equal(state.notebook.artifacts[0].contentPending, undefined);
  assert.equal(await NB.fillPending(() => state, dispatch, patch), 0, 'once');
  // Edited while its text was still coming back: the edit is what is saved.
  const saved2 = NB.saveNotebook({ artifacts: [{ id: 'r182b', preview: 'P', content: 'old '.repeat(3000) }] });
  FS.File.prototype.textSync = function () { throw new Error('File does not exist'); };
  let l2;
  try { l2 = NB.loadNotebook(saved2); } finally { FS.File.prototype.textSync = orig; }
  const edited = { ...l2.artifacts[0], content: 'new '.repeat(3000) };
  const out = NB.saveNotebook({ artifacts: [edited] });
  assert.equal(new FS.File(out.artifacts[0].content.__file).textSync(), 'new '.repeat(3000), 'the edit wins');
  let s2 = { notebook: { artifacts: [edited] } };
  assert.equal(await NB.fillPending(() => s2, (x) => { s2 = x; }, patch), 0, 'an edited entry is not overwritten by the old text');
  // A file that is really gone stays "missing" (as before).
  const gone = NB.loadNotebook({ artifacts: [{ id: 'gone', preview: 'Preview', content: { __file: 'file:///nope/gone.txt', len: 9999 } }] });
  assert.equal(gone.artifacts[0].contentMissing, true);
  assert.match(src('src/store/index.js'), /persistStore\(store, null, \(\) => \{[\s\S]*fillPending\(store\.getState, store\.dispatch, patchArtifact\)/);
  ok('a long Library text still coming back at start keeps its file, is put in when it arrives, and an edit made meanwhile wins');
}

{
  const fsw = src('src/platform/web/file-system.js');
  assert.match(fsw, /const order = Object\.keys\(index\)\.sort\(\(x, y\) => \(y\.startsWith\('\/document\/notebook\/'\) \? 1 : 0\) - \(x\.startsWith\('\/document\/notebook\/'\) \? 1 : 0\)\);/);
  assert.match(fsw, /for \(let i = 0; i < order\.length; i \+= 6\) await Promise\.all\(order\.slice\(i, i \+ 6\)\.map\(one\)\);/);
  assert.match(fsw, /if \(files\.has\(path\)\) return;\s+\/\/ written meanwhile: the newer copy stays/);
  assert.match(fsw, /if \(v\?\.data && nativeFiles && !files\.has\(path\)\) \{/, 'an old IndexedDB copy never overwrites a newer file on the disk');
  ok('at start the Library\'s texts come back first, then the rest six at a time; a file written meanwhile keeps its newer copy');
}

{
  // Entries an earlier version saved with only their preview: the text comes back from their file.
  const FS = await import('expo-file-system');
  const NB = await import('../../src/store/notebookFiles.js');
  const long = 'Recovered text. '.repeat(1000);
  NB.saveNotebook({ artifacts: [{ id: 'r182c', preview: 'Recovered…', content: long }] });     // its file
  const lost = { id: 'r182c', preview: 'Recovered…', content: 'Recovered…', contentMissing: true };
  const back = NB.loadNotebook({ artifacts: [lost] }).artifacts[0];
  assert.equal(back.content, long, 'the text is back');
  assert.equal(back.contentMissing, undefined);
  const editedSince = NB.loadNotebook({ artifacts: [{ ...lost, content: 'I rewrote it myself' }] }).artifacts[0];
  assert.equal(editedSince.content, 'I rewrote it myself', 'an entry edited since keeps the edit');
  const orig = FS.File.prototype.textSync;
  FS.File.prototype.textSync = function () { throw new Error('File does not exist'); };
  let later;
  try { later = NB.loadNotebook({ artifacts: [lost] }).artifacts[0]; } finally { FS.File.prototype.textSync = orig; }
  assert.equal(later.content, 'Recovered…');
  assert.ok(later.contentPending?.ref?.__file, 'not readable yet: it waits for its file like any other');
  let st = { notebook: { artifacts: [later] } };
  const dispatch = (act) => { st = { notebook: { artifacts: st.notebook.artifacts.map(x => (x.id === act.payload.id ? { ...x, ...act.payload } : x)) } }; };
  assert.equal(await NB.fillPending(() => st, dispatch, (p) => ({ payload: p })), 1);
  assert.equal(st.notebook.artifacts[0].content, long);
  const nothing = NB.loadNotebook({ artifacts: [{ id: 'r182-none', preview: 'P', content: 'P', contentMissing: true }] }).artifacts[0];
  assert.equal(nothing.contentMissing, true, 'no file: as before');
  ok('entries saved with only their preview before this round get their text back from their file (unless edited since)');
}
