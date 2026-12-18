/**
 * Round 128 — asked (16 Dec, 00:36): how local models really work on the desktop app; `npm run llama`
 * found nothing for the machine; how to build llama.cpp for each machine; "we only need to run
 * Vexyline and the models should work right there, out of the box".
 *
 *   · the pinned llama.cpp (b13190) had no release files at all — now b13269, in one file
 *     (desktop/llama-version.txt) that the build script and the app both read
 *   · `npm run llama`: when GitHub's list cannot be read, the file names are tried directly
 *   · `npm run build` fetches llama.cpp when it is not bundled, and goes on when it cannot
 *   · the app gets llama.cpp for its computer by itself (llamainstall.rs) — before a model loads, or
 *     with "Get llama.cpp for this computer" — showing the download
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const S = await import('../../src/services/gguf/store.js');
  const calls = [];
  let found = false;
  S.setGgufBackend({
    kind: 'desktop',
    info: async () => ({ engine: { found } }),
    list: async () => [{ id: 'm1', name: 'M' }],
    install: async (onProgress) => { calls.push('install'); onProgress({ done: 5, total: 10 }); assert.deepEqual(S.ggufSnapshot().engineInstall, { done: 5, total: 10, error: null, speed: 0 }); /* round 130: with its speed */ found = true; return '/data/llama/llama-server'; },
    load: async (id) => { calls.push(`load ${id}`); return { port: 1, key: 'k', ctx: 4096 }; },
    unload: async () => {},
  });
  await S.refreshGguf();
  await S.ensureGguf('m1');
  assert.deepEqual(calls, ['install', 'load m1'], 'llama.cpp first, then the model');
  assert.equal(S.ggufSnapshot().engineInstall, null);
  assert.equal(S.ggufSnapshot().info.engine.found, true);
  await S.unloadGguf();
  await S.ensureGguf('m1');
  assert.deepEqual(calls, ['install', 'load m1', 'load m1'], 'not fetched again');

  S.setGgufBackend({ info: async () => ({ engine: { found: false } }), list: async () => [], install: async () => { throw new Error('GitHub could not be reached'); }, load: async () => ({}), unload: async () => {} });
  S.ggufSnapshot().info = null;
  await S.refreshGguf();
  await assert.rejects(S.ensureEngine(), (e) => e.code === 'engine_install_failed');
  assert.match(S.ggufSnapshot().engineInstall.error, /GitHub could not be reached/);
  ok('the desktop app gets llama.cpp before the first model loads — with its progress, once');
}

{
  const tag = src('desktop/llama-version.txt').trim();
  assert.equal(tag, 'b13269', 'b13190 had no release files');
  const ins = src('desktop/src-tauri/src/llamainstall.rs');
  assert.match(ins, /https:\/\/github\.com\/ggml-org\/llama\.cpp\/releases\/download/, 'only llama.cpp\'s own releases');
  assert.match(ins, /did not match GitHub's SHA-256 — not used/);
  assert.match(ins, /target\.with_extension\("new"\)/, 'never a half-unpacked folder taken for an engine');
  const eng = src('desktop/src-tauri/src/engine.rs');
  assert.match(eng, /crate::llamainstall::dir\(app\)/, 'found where the app put it');
  assert.match(eng, /None => crate::llamainstall::install\(&app, None\)\.await\?/, 'a model starting gets it too');
  assert.match(src('desktop/src-tauri/src/lib.rs'), /llamainstall::engine_install,/);
  const scr = src('src/screens/settings/GgufModelsScreen.js');
  assert.match(scr, /gguf\.engineGet/); assert.match(scr, /gguf\.engineGetting/);
  assert.ok(!/gguf\.noEngine/.test(scr), '"not found: reinstall…" is gone');
  assert.match(src('src/services/gguf/desktopBackend.js'), /invoke\('engine_install', \{ onProgress: ch \}\)/);
  assert.match(src('docs/vexy/05-on-device-models.md'), /Get llama\.cpp for this computer/);
  ok('llama.cpp b13269 from its own releases, checked and unpacked safely; the models page offers it and shows the download');
}
