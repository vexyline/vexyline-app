/**
 * Round 183 — the desktop app with no 1 GiB ceiling (round 181) read EVERY kept file into memory at each
 * start: a Library of videos would fill the memory. Now a file of 4 MB or more stays on the disk at start
 * and comes in when first used (loaded(): pictures, recordings and videos already wait for it); folder
 * sizes count it. Videos get a live address like pictures (a kept blob: address from an earlier run was
 * dead in the desktop app, and a big video is not in memory until used).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const big = new Uint8Array(5 * 1024 * 1024).fill(9);
  const small = new Uint8Array(100 * 1024).fill(4);
  const disk = new Map([['/document/media/film.mp4', { data: big, mtime: 1700000000000 }], ['/document/media/photo.jpg', { data: small, mtime: 1700000000001 }]]);
  const gets = [];
  const store = new Map([['vxfs-index', JSON.stringify({ '/document/media/film.mp4': [big.length, 1700000000000], '/document/media/photo.jpg': [small.length, 1700000000001] })]]);
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  globalThis.__TAURI__ = { core: { invoke: async (cmd, args, opts) => {
    if (cmd === 'vxfs_list') return [...disk].map(([p, f]) => [p, f.data.length, f.mtime]);
    if (cmd === 'vxfs_get') { gets.push(args.path); const f = disk.get(args.path); if (!f) throw new Error('no'); return f.data.buffer.slice(0); }
    if (cmd === 'vxfs_put') { disk.set(decodeURIComponent(opts.headers['vxfs-path']), { data: args, mtime: 1 }); return null; }
    if (cmd === 'vxfs_del') { disk.delete(args.path); return null; }
    throw new Error(cmd);
  } } };
  try {
    const FS = await import('../../src/platform/web/file-system.js');
    await FS.hydrated;
    assert.deepEqual(gets, ['/document/media/photo.jpg'], 'only the small file is read at start');
    const film = new FS.File('/document/media/film.mp4');
    assert.ok(film.exists, 'the big one is there');
    assert.equal(film.size, big.length, 'with its size');
    assert.equal(film.info().exists, true);
    assert.equal(new FS.Directory('/document/media').size, big.length + small.length, 'and the folder counts it');
    assert.throws(() => film.bytesSync(), /does not exist/, 'not in memory yet');
    assert.equal((await film.bytes()).length, big.length, 'read when used');
    assert.deepEqual(gets, ['/document/media/photo.jpg', '/document/media/film.mp4']);
  } finally { delete globalThis.__TAURI__; delete globalThis.localStorage; }
  assert.match(src('src/platform/web/file-system.js'), /export const LAZY_MIN = 4 \* 1024 \* 1024;/);
  ok('the desktop app reads a big kept file (4 MB or more) when it is used, not at every start');
}

{
  const v = src('src/components/media/VideoPlayer.js');
  assert.match(v, /import \{ liveFileUri, liveFileUriAsync \} from '\.\.\/\.\.\/utils\/localUri';/);
  assert.match(v, /function useLiveUri\(uri\) \{/);
  assert.match(v, /const uri = useLiveUri\(given\);\s*if \(!given\) return null;/);
  ok('videos play from a live address in the desktop app, as pictures do');
}

{
  assert.match(src('src/services/storage/usage.js'), /other\.bytes = isDesktop\(\) \? other\.bytes \+ est\.usage : Math\.max\(other\.bytes, est\.usage - counted\);/);
  ok('Data and storage on the desktop counts the files on the disk and the page\'s own storage, both');
}
