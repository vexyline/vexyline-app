/**
 * Round 184 — in the desktop app a big file read when used (round 183) stayed in memory for the rest of
 * the session: watching a Library's videos one after another still filled the memory. Now at most
 * LAZY_KEEP bytes of such files stay; the least recently used leave again (they are on the disk; one
 * whose write is not finished stays), and come back when used. Their address does not change.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const MB = 1024 * 1024;
  const mk = (n, v) => new Uint8Array(n * MB).fill(v);
  const disk = new Map([['/document/v/a.mp4', { data: mk(5, 1), mtime: 1 }], ['/document/v/b.mp4', { data: mk(5, 2), mtime: 2 }], ['/document/v/c.mp4', { data: mk(5, 3), mtime: 3 }]]);
  const store = new Map([['vxfs-index', JSON.stringify(Object.fromEntries([...disk].map(([p, f]) => [p, [f.data.length, f.mtime]])))]]);
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  let release = null;
  globalThis.__TAURI__ = { core: { invoke: async (cmd, args, opts) => {
    if (cmd === 'vxfs_list') return [...disk].map(([p, f]) => [p, f.data.length, f.mtime]);
    if (cmd === 'vxfs_get') return disk.get(args.path).data.buffer.slice(0);
    if (cmd === 'vxfs_put') { await new Promise(r => { release = r; }); disk.set(decodeURIComponent(opts.headers['vxfs-path']), { data: args, mtime: 9 }); return null; }
    if (cmd === 'vxfs_del') { disk.delete(args.path); return null; }
    throw new Error(cmd);
  } } };
  try {
    const FS = await import('../../src/platform/web/file-system.js');
    await FS.hydrated;
    const inMemory = (p) => { try { new FS.File(p).bytesSync(); return true; } catch { return false; } };
    const keep = 12 * MB;                          // room for two of the three
    for (const p of ['/document/v/a.mp4', '/document/v/b.mp4']) { await new FS.File(p).loaded(); FS.useLazy(p, keep); }
    assert.ok(inMemory('/document/v/a.mp4') && inMemory('/document/v/b.mp4'));
    await new FS.File('/document/v/c.mp4').loaded(); FS.useLazy('/document/v/c.mp4', keep);
    assert.equal(inMemory('/document/v/a.mp4'), false, 'the least recently used left memory');
    assert.ok(inMemory('/document/v/b.mp4') && inMemory('/document/v/c.mp4'));
    assert.ok(new FS.File('/document/v/a.mp4').exists, 'still there');
    assert.equal((await new FS.File('/document/v/a.mp4').bytes()).length, 5 * MB, 'and read again when used');
    // A big file being written stays until its write is done.
    const w = new FS.File('/document/v/new.mp4');
    w.write(mk(6, 7));
    FS.useLazy('/document/v/b.mp4', 1);
    assert.ok(inMemory('/document/v/new.mp4'), 'its write is not finished');
    release();
    await new Promise(r => setTimeout(r, 10));
    FS.useLazy('/document/v/b.mp4', 1);
    assert.equal(inMemory('/document/v/new.mp4'), false, 'written: it may leave');
    assert.ok(new FS.File('/document/v/new.mp4').exists);
  } finally { delete globalThis.__TAURI__; delete globalThis.localStorage; }
  const fsw = src('src/platform/web/file-system.js');
  assert.match(fsw, /export const LAZY_KEEP = 256 \* 1024 \* 1024;/);
  assert.match(fsw, /had\.data === f\.data \|\| \(f\.reread && had\.size === f\.data\.length\)/, 'a big file read back keeps its address');
  ok('big files read when used leave memory again past 256 MB (least recently used first, never one still being written)');
}
