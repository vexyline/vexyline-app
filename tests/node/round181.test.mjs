/**
 * Round 181 — the Linux desktop app, driven under Xvfb, again:
 *   1. its files lived in the webview's IndexedDB, which WebKitGTK caps at 1 GiB per site
 *      (origin-storage-ratio): past it a write failed unheard and the file was gone after a restart.
 *      Now on the disk (desktop/src-tauri/src/vxfs.rs: put/get/del/list/free; files kept by an earlier
 *      version move there as they are read back);
 *   2. Data and storage spoke of "this browser" and showed the 1 GiB as the space left; its ring was cut
 *      flat on the left and its label ran over the ring;
 *   3. the theme sheet showed five of eight themes;
 *   4. Calls offered ALSA's "null" device as a microphone and as speakers.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  // A desktop app (window.__TAURI__) with one big file from an earlier run on the disk and one only in
  // the index (as an IndexedDB-era file would be — no IndexedDB here, so it is dropped from the index).
  const calls = [];
  const disk = new Map([['/document/library/old.pdf', { data: new Uint8Array(40000).fill(7), mtime: 1700000000000 }]]);
  const store = new Map([['vxfs-index', JSON.stringify({ '/document/library/old.pdf': [40000, 1700000000000], '/document/gone.bin': [50000, 1] })]]);
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; },
  };
  globalThis.__TAURI__ = { core: { invoke: async (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    if (cmd === 'vxfs_list') return [...disk].map(([p, f]) => [p, f.data.length, f.mtime]);
    if (cmd === 'vxfs_get') { const f = disk.get(args.path); if (!f) throw new Error('could not read'); return f.data.buffer.slice(0); }
    if (cmd === 'vxfs_put') { disk.set(decodeURIComponent(opts.headers['vxfs-path']), { data: args, mtime: +opts.headers['vxfs-mtime'] }); return null; }
    if (cmd === 'vxfs_del') { disk.delete(args.path); return null; }
    throw new Error('unknown ' + cmd);
  } } };
  try {
    const FS = await import('../../src/platform/web/file-system.js');
    assert.ok(FS.nativeFiles, 'the desktop store is used');
    await FS.hydrated;
    const old = new FS.File('/document/library/old.pdf');
    assert.ok(old.exists, 'a big file from the last run comes back from the disk');
    assert.equal((await old.bytes()).length, 40000);
    assert.equal(new FS.File('/document/gone.bin').exists, false, 'a file neither store has is not there');
    await new Promise(r => setTimeout(r, 260));
    assert.equal(JSON.parse(store.get('vxfs-index'))['/document/gone.bin'], undefined, '… and the saved index forgets it');
    const big = new FS.File('/document/library/new é.bin');
    big.create();
    big.write(new Uint8Array(70000).fill(3));
    await new Promise(r => setTimeout(r, 20));
    const puts = calls.filter(c => c.cmd === 'vxfs_put');
    const last = puts[puts.length - 1];
    assert.ok(last.args instanceof Uint8Array && last.args.length === 70000, 'the bytes are the body, not base64');
    assert.equal(last.opts.headers['vxfs-path'], encodeURIComponent('/document/library/new é.bin'));
    assert.ok(+last.opts.headers['vxfs-seq'] > 0);
    assert.ok(disk.has('/document/library/new é.bin'), 'on the disk');
    const seqs = puts.map(c => +c.opts.headers['vxfs-seq']);
    assert.deepEqual([...seqs].sort((a, b) => a - b), seqs, 'the order the page made its changes in, rising');
    big.delete();
    await new Promise(r => setTimeout(r, 20));
    const del = calls.filter(c => c.cmd === 'vxfs_del').pop();
    assert.equal(del.args.path, '/document/library/new é.bin');
    assert.ok(del.args.seq > seqs[seqs.length - 1], 'a delete after the write it follows');
    assert.ok(!disk.has('/document/library/new é.bin'));
  } finally { delete globalThis.__TAURI__; delete globalThis.localStorage; }
  const rs = src('desktop/src-tauri/src/vxfs.rs');
  assert.match(rs, /pub fn rel\(path: &str\) -> Option<PathBuf>/);
  assert.match(rs, /if part == "\." \|\| part == "\.\." \|\| part\.len\(\) > 255 \|\| part\.contains\(':'\) \{ return None; \}/, 'a path never leaves files/');
  assert.match(rs, /map\.get\(path\)\.is_some_and\(\|&last\| last > seq\)/, 'a late older change is dropped');
  const lib = src('desktop/src-tauri/src/lib.rs');
  assert.match(lib, /vxfs::vxfs_put, vxfs::vxfs_get, vxfs::vxfs_del, vxfs::vxfs_list, vxfs::vxfs_free,/);
  ok('the desktop app keeps files on the disk (no 1 GiB ceiling), reads them back after a restart, and writes in the page\'s order');
}

{
  const pie = await import('../../src/utils/ringSweeps.js');
  const s = pie.sweeps([26_500_000, 1_000, 5_000]);
  assert.ok(Math.abs(s.reduce((a, b) => a + b, 0) - 360) < 1e-9, 'together exactly the ring');
  assert.ok(s[1] >= 0.8 && s[2] >= 0.8, 'a tiny part still shows');
  assert.ok(s[0] < 360 && s[0] > 358);
  assert.deepEqual(pie.sweeps([0, 0]), [0, 0]);
  const p = src('src/components/settings/StoragePie.js');
  assert.match(p, /A \$\{ro\} \$\{ro\} 0 0 1 \$\{p\(ro, am\)\} A \$\{ro\} \$\{ro\} 0 0 1 \$\{p\(ro, a1\)\}/, 'two halves, never over 180°');
  assert.match(p, /numberOfLines=\{2\}[^>]*maxWidth: size - stroke \* 2 - 16/, 'the label stays in the hole');
  const d = src('src/screens/settings/DataStorageScreen.js');
  assert.match(d, /IS_WEB && !IS_DESKTOP \? t\('settings\.data\.freeWeb'/, 'the desktop app shows the disk\'s free space');
  assert.match(d, /\{IS_WEB && !IS_DESKTOP && \(<>\s*<SectionHeader title=\{t\('settings\.data\.browser', 'In this browser'\)\} \/>/);
  assert.match(src('src/services/storage/usage.js'), /const disk = await invoke\('vxfs_free'\)\.catch\(\(\) => null\);/);
  for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const j = JSON.parse(src(`src/i18n/locales/${l}/settings.json`));
    assert.ok(j.data.subtitleDesktop && j.data.desktopHint, `${l}: the desktop's words`);
  }
  ok('Data and storage on the desktop: this computer, the disk\'s free space, a whole ring with its label inside — 11 languages');
}

{
  const g = src('src/screens/settings/GeneralSettingsScreen.js');
  assert.match(g, /const themeSnap = Math\.min\(0\.9, Math\.max\(0\.4, \(72 \+ THEME_OPTIONS\.length \* 59 \+ 48\) \/ Dimensions\.get\('window'\)\.height\)\);/);
  assert.match(g, /snapTo=\{themeSnap\}/);
  ok('the theme sheet as tall as its themes');
}

{
  const dv = src('desktop/src-tauri/src/calls/devices.rs');
  assert.match(dv, /pub fn offered\(id: &str\) -> bool \{\s*id\.split_once\(':'\)\.map\(\|\(_, dev\)\| dev\) != Some\("null"\)/);
  assert.match(dv, /if !offered\(&id\) \{ return None; \}/);
  ok('Calls no longer offers ALSA\'s "null" device (it silences a call)');
}

{
  assert.match(src('src/screens/settings/GeneralSettingsScreen.js'), /backgroundColor: i\.accent \|\| theme\.colors\.accent, borderWidth: StyleSheet\.hairlineWidth, borderColor: theme\.colors\.borderStrong \|\| theme\.colors\.border/);
  ok('every theme\'s dot has an edge (Ink\'s was lost on a dark sheet)');
}
