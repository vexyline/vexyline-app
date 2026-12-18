/**
 * The desktop app's build scripts (round 117): which llama.cpp release file each platform takes, what
 * of it goes into the app, and the AUR package.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickAsset, needed, keepNames, LLAMA_TAG, defaultVariant, cmakeArgs, guessNames } from '../scripts/fetch-llama.mjs';
import { pkgbuild, srcinfo, debUrl } from '../aur/update.mjs';

const T = LLAMA_TAG;
const names = [
  `llama-${T}-bin-macos-arm64.zip`, `llama-${T}-bin-macos-x64.zip`, `llama-${T}-bin-ubuntu-x64.zip`, `llama-${T}-bin-ubuntu-vulkan-x64.zip`,
  `llama-${T}-bin-win-cpu-x64.zip`, `llama-${T}-bin-win-vulkan-x64.zip`, `llama-${T}-bin-win-cuda-12.4-x64.zip`, `cudart-llama-bin-win-cuda-12.4-x64.zip`,
  `llama-${T}-xcframework.zip`,
];

test('each platform takes its own llama.cpp build — with the GPU by default (round 118)', () => {
  assert.equal(pickAsset(names, 'linux', 'x64'), `llama-${T}-bin-ubuntu-vulkan-x64.zip`, 'Vulkan: NVIDIA, AMD and Intel GPUs; the CPU without a driver');
  assert.equal(pickAsset(names, 'linux', 'x64', 'cpu'), `llama-${T}-bin-ubuntu-x64.zip`);
  assert.equal(pickAsset(names, 'win32', 'x64'), `llama-${T}-bin-win-vulkan-x64.zip`);
  assert.equal(pickAsset(names, 'win32', 'x64', 'cpu'), `llama-${T}-bin-win-cpu-x64.zip`);
  assert.equal(defaultVariant('darwin'), 'metal');
  assert.equal(pickAsset(names, 'darwin', 'arm64'), `llama-${T}-bin-macos-arm64.zip`);
  assert.equal(pickAsset(names, 'darwin', 'x64'), `llama-${T}-bin-macos-x64.zip`, 'an Intel Mac build made on Apple silicon');
  assert.equal(pickAsset([`llama-${T}-bin-ubuntu-vulkan-x64.tar.gz`], 'linux', 'x64'), `llama-${T}-bin-ubuntu-vulkan-x64.tar.gz`, 'tar.gz too');
  assert.equal(pickAsset(names, 'linux', 'arm64'), null);
});

test('round 128: one llama.cpp version for the build and the app; names tried when GitHub\'s list cannot be read', () => {
  const file = fs.readFileSync(new URL('../llama-version.txt', import.meta.url), 'utf8').trim();
  assert.equal(LLAMA_TAG, file);
  assert.match(fs.readFileSync(new URL('../src-tauri/src/llamainstall.rs', import.meta.url), 'utf8'), /include_str!\("\.\.\/\.\.\/llama-version\.txt"\)/, 'the app reads the same file');
  assert.deepEqual(guessNames('b1', 'linux', 'x64'), ['llama-b1-bin-ubuntu-vulkan-x64.tar.gz', 'llama-b1-bin-ubuntu-vulkan-x64.zip']);
  assert.deepEqual(guessNames('b1', 'linux', 'x64', 'cpu'), ['llama-b1-bin-ubuntu-x64.tar.gz', 'llama-b1-bin-ubuntu-x64.zip']);
  assert.equal(guessNames('b1', 'win32', 'x64')[0], 'llama-b1-bin-win-vulkan-x64.zip');
  assert.equal(guessNames('b1', 'darwin', 'arm64')[0], 'llama-b1-bin-macos-arm64.tar.gz');
  assert.deepEqual(guessNames('b1', 'darwin', 'x64'), [], 'Intel Macs: --build or Homebrew');
  assert.ok(needed('libllama-server-impl.so') && needed('libllama.so.1'));
  assert.ok(!needed('libllama-cli-impl.so') && !needed('libllama-quantize-impl.so') && !needed('libggml-rpc.so'), 'other tools\' libraries are left out');
  const pre = fs.readFileSync(new URL('../scripts/preflight.mjs', import.meta.url), 'utf8');
  assert.match(pre, /node scripts\/fetch-llama\.mjs/, 'a build fetches llama.cpp when it is not bundled');
  assert.match(pre, /the app will get it by itself/, '…and goes on when it cannot');
  const root = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(root.scripts.llama, 'npm --prefix desktop run llama --', '`npm run llama` from the project folder too');
});

test('a llama.cpp built here is built like its releases', () => {
  const lin = cmakeArgs('linux', 'x64');
  assert.ok(lin.includes('-DGGML_VULKAN=ON') && lin.includes('-DGGML_BACKEND_DL=ON') && lin.includes('-DGGML_CPU_ALL_VARIANTS=ON'));
  assert.ok(lin.includes('-DGGML_NATIVE=OFF'), 'never only for the CPU it was built on');
  assert.ok(!cmakeArgs('linux', 'x64', 'cpu').includes('-DGGML_VULKAN=ON'));
  const mac = cmakeArgs('darwin', 'x64');
  assert.ok(mac.includes('-DGGML_METAL=ON') && mac.includes('-DCMAKE_OSX_ARCHITECTURES=x86_64') && mac.includes('-DCMAKE_OSX_DEPLOYMENT_TARGET=13.3'));
});

test('only llama-server and its libraries go into the app — one copy of each', () => {
  assert.ok(needed('llama-server') && needed('llama-server.exe') && needed('ggml-cpu.dll') && needed('libllama.dylib') && needed('libggml.so.1') && needed('LICENSE'));
  assert.ok(!needed('llama-cli') && !needed('llama-quantize.exe') && !needed('rpc-server'));
  const real = { 'libllama.so': 'r1', 'libllama.so.1': 'r1', 'libllama.so.1.1.1': 'r1', 'libmtmd.so.1': 'r2', 'libx.so': 'r3', 'llama-server': 'r4', 'a.dylib': 'r5', 'a.0.dylib': 'r5' };
  assert.deepEqual(keepNames(Object.keys(real), n => real[n]), ['a.dylib', 'libllama.so.1', 'libmtmd.so.1', 'libx.so', 'llama-server']);
});

test('the AUR package: the release .deb, checked', () => {
  const sha = 'ab'.repeat(32);
  const p = pkgbuild({ version: '0.9.0', repo: 'vexyline/vexyline-app', sha256: sha });
  assert.match(p, /^pkgname=vexyline-desktop-bin$/m);
  assert.match(p, /^pkgver=0\.9\.0$/m);
  assert.match(p, new RegExp(`sha256sums_x86_64=\\('${sha}'\\)`));
  assert.match(p, /depends=\('webkit2gtk-4\.1'/);
  assert.match(p, /'vulkan-icd-loader'/, 'the GPU for local models');
  // Round 134: calls run on the app's own engine (sound through ALSA); WebRTC plug-ins are not needed.
  assert.match(p, /'alsa-lib'/, 'the sound devices for calls');
  // Round 137: GStreamer's good plugins come with it (videos in the webview); sound files the app plays itself.
  assert.match(p, /'gst-plugins-good'\)/);
  assert.doesNotMatch(p, /gst-plugins-bad/);
  assert.match(p, /bsdtar -xf data\.tar\.\* -C "\$\{pkgdir\}"/);
  assert.equal(debUrl('vexyline/vexyline-app', '0.9.0'), 'https://github.com/vexyline/vexyline-app/releases/download/desktop-v0.9.0/Vexyline_0.9.0_amd64.deb');
  const s = srcinfo({ version: '0.9.0', repo: 'vexyline/vexyline-app', sha256: sha });
  assert.match(s, /^pkgbase = vexyline-desktop-bin$/m);
  assert.match(s, /^\tsha256sums_x86_64 = ab/m);
  assert.match(s, /^pkgname = vexyline-desktop-bin$/m);
  assert.throws(() => pkgbuild({ version: '0.9', repo: 'r', sha256: sha }));
  assert.throws(() => pkgbuild({ version: '0.9.0', repo: 'r', sha256: 'SKIP' }), /SHA-256/);
});
