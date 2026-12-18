#!/usr/bin/env node
/**
 * llama.cpp for the desktop app (round 117): `llama-server` and its libraries for THIS platform, from
 * the pinned llama.cpp release on GitHub, into src-tauri/llama/ (bundled as the app's resources).
 *
 *   npm run llama                      the release asset for this OS/CPU (its SHA-256 checked when
 *                                      GitHub lists one) — with the GPU (round 118): Vulkan on
 *                                      Windows and Linux (NVIDIA, AMD, Intel), Metal on Apple silicon.
 *                                      Those builds load their backends by themselves: without a
 *                                      Vulkan driver llama.cpp uses the CPU (the best variant for it).
 *   npm run llama -- --variant cpu     the CPU-only build instead
 *   npm run llama -- --arch x64        another CPU's build
 *   npm run llama -- --build           build llama.cpp LLAMA_TAG from source here (git, cmake, a C++
 *                                      compiler; for Vulkan the Vulkan SDK / libvulkan-dev + glslc) —
 *                                      Intel Macs: llama.cpp ships no build for them any more
 *   npm run llama -- --from DIR        copy from a llama.cpp you built (DIR has llama-server)
 *
 * GITHUB_TOKEN (in CI) avoids GitHub's rate limit.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// Round 128: one place for the version — the app reads the same file when it gets llama.cpp itself.
export const LLAMA_TAG = fs.readFileSync(path.join(here, 'llama-version.txt'), 'utf8').trim();
const dest = path.join(here, 'src-tauri', 'llama');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';

/** The build each platform gets by default: the GPU one (round 118). Pure — tested. */
export const defaultVariant = (platform) => (platform === 'darwin' ? 'metal' : 'vulkan');

/** The release asset for a platform. Pure — tested (desktop/tests). */
export function pickAsset(names, platform, arch, variant = defaultVariant(platform)) {
  const ext = '\\.(zip|tar\\.gz)$';
  const want = platform === 'win32'
    ? [new RegExp(`-bin-win-${variant}-${arch === 'arm64' ? 'arm64' : 'x64'}${ext}`)]
    : platform === 'darwin'
      // Metal is in the one macOS build (Apple silicon); llama.cpp stopped building for Intel Macs
      // (b13190) — those build it (--build).
      ? (arch === 'arm64' ? [new RegExp(`-bin-macos-arm64${ext}`)] : [new RegExp(`-bin-macos-x64${ext}`)])
      : variant === 'cpu'
        ? [new RegExp(`-bin-ubuntu-${arch === 'arm64' ? 'arm64' : 'x64'}${ext}`)]
        : [new RegExp(`-bin-ubuntu-${variant}-${arch === 'arm64' ? 'arm64' : 'x64'}${ext}`)];
  for (const re of want) { const n = names.find(x => re.test(x)); if (n) return n; }
  return null;
}

/** The release file names to try when GitHub's list cannot be read, best first. Pure — tested. */
export function guessNames(tag, platform, arch, variant = defaultVariant(platform)) {
  const a = arch === 'arm64' ? 'arm64' : 'x64';
  const stems = platform === 'win32' ? [`win-${variant === 'cpu' ? 'cpu' : variant}-${a}`]
    : platform === 'darwin' ? (a === 'arm64' ? ['macos-arm64'] : [])
      : [variant === 'cpu' ? `ubuntu-${a}` : `ubuntu-${variant}-${a}`];
  return stems.flatMap(st => (platform === 'win32' ? [`llama-${tag}-bin-${st}.zip`, `llama-${tag}-bin-${st}.tar.gz`] : [`llama-${tag}-bin-${st}.tar.gz`, `llama-${tag}-bin-${st}.zip`]));
}

/** What goes into the app: llama-server and the shared libraries it loads. Pure — tested. */
// Round 128: newer releases split each tool into a library of its own (libllama-cli-impl.so, …): only the
// server's is kept (~20 MB less), and the RPC backend (other machines' GPUs) is not used here.
export const needed = (name) => (name === 'llama-server' || name === 'llama-server.exe'
  || /\.(dll|dylib)$/i.test(name) || /\.so(\.\d+)*$/.test(name) || /^LICENSE/i.test(name))
  && !(/-impl\.(so|dll|dylib)/i.test(name) && !/server-impl\./i.test(name)) && !/ggml-rpc\./i.test(name);

/**
 * One copy of each library (the archives have libX.so → libX.so.1 → libX.so.1.2.0 links; bundled
 * resources would hold each as a full copy): the name programs load — the soname `libX.so.N` — else
 * the shortest. Pure — tested.
 */
export function keepNames(names, realOf) {
  const groups = new Map();
  for (const n of names) { const r = realOf(n); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(n); }
  const out = [];
  for (const g of groups.values()) {
    out.push(g.find(n => /\.so\.\d+$/.test(n)) || g.sort((a, b) => a.length - b.length)[0]);
  }
  return out.sort();
}

/** cmake's options for a build like llama.cpp's own releases. Pure — tested. */
export function cmakeArgs(platform, arch, variant = defaultVariant(platform)) {
  const a = ['-DCMAKE_BUILD_TYPE=Release', '-DGGML_NATIVE=OFF', '-DLLAMA_BUILD_TESTS=OFF', '-DLLAMA_BUILD_EXAMPLES=OFF'];
  if (platform === 'darwin') {
    a.push('-DGGML_METAL=ON', '-DGGML_METAL_EMBED_LIBRARY=ON', '-DCMAKE_OSX_DEPLOYMENT_TARGET=13.3',
      '-DCMAKE_INSTALL_RPATH=@loader_path', '-DCMAKE_BUILD_WITH_INSTALL_RPATH=ON',
      `-DCMAKE_OSX_ARCHITECTURES=${arch === 'x64' ? 'x86_64' : 'arm64'}`);
    // Rosetta-free Intel builds have no AMX/… — the plain variants.
    if (arch === 'x64') a.push('-DGGML_AVX2=ON', '-DGGML_FMA=ON', '-DGGML_F16C=ON');
  } else {
    // Each CPU gets its best variant at run time; the GPU backend is loaded only when its driver is there.
    a.push('-DGGML_BACKEND_DL=ON', '-DGGML_CPU_ALL_VARIANTS=ON');
    if (variant === 'vulkan') a.push('-DGGML_VULKAN=ON');
    if (platform === 'linux') a.push("-DCMAKE_INSTALL_RPATH=$ORIGIN", '-DCMAKE_BUILD_WITH_INSTALL_RPATH=ON');
  }
  return a;
}

function build(arch, variant) {
  const src = path.join(os.tmpdir(), `llama.cpp-${LLAMA_TAG}`);
  if (!fs.existsSync(path.join(src, 'CMakeLists.txt'))) {
    execFileSync('git', ['clone', '--depth', '1', '--branch', LLAMA_TAG, 'https://github.com/ggml-org/llama.cpp', src], { stdio: 'inherit' });
  }
  const out = path.join(src, `build-${process.platform}-${arch}-${variant}`);
  execFileSync('cmake', ['-S', src, '-B', out, ...cmakeArgs(process.platform, arch, variant)], { stdio: 'inherit' });
  execFileSync('cmake', ['--build', out, '--config', 'Release', '-j', String(Math.max(2, os.cpus().length)), '--target', 'llama-server'], { stdio: 'inherit' });
  copyFrom(path.join(out, 'bin'));
}

function copyFrom(dir) {
  const found = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else found.push(p); } };
  walk(dir);
  const server = found.find(p => path.basename(p) === exe);
  if (!server) throw new Error(`no ${exe} in ${dir}`);
  const from = path.dirname(server);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(dest)) if (f !== 'README.md') fs.rmSync(path.join(dest, f), { recursive: true, force: true });
  let n = 0;
  const names = fs.readdirSync(from).filter(f => needed(f) && fs.statSync(path.join(from, f)).isFile());
  for (const f of keepNames(names, (f) => fs.realpathSync(path.join(from, f)))) {
    fs.copyFileSync(path.join(from, f), path.join(dest, f));
    if (f === exe) fs.chmodSync(path.join(dest, f), 0o755);
    n += 1;
  }
  // Linux (round 118): debug symbols out — ~5 MB less in the app. (Not on macOS: it would break the
  // libraries' signatures; Windows' DLLs carry none.)
  if (process.platform === 'linux') {
    try {
      const files = fs.readdirSync(dest).filter(f => f === exe || /\.so(\.\d+)*$/.test(f)).map(f => path.join(dest, f));
      execFileSync('strip', ['--strip-unneeded', ...files]);
    } catch (e) { console.warn(`(not stripped: ${e.message})`); }
  }
  console.log(`✓ ${n} files → ${path.relative(process.cwd(), dest)}`);
}

async function main() {
  const from = opt('--from');
  if (from) return copyFrom(path.resolve(from));
  const variant = opt('--variant') || process.env.LLAMA_VARIANT || defaultVariant(process.platform);
  if (args.includes('--build') || process.env.LLAMA_BUILD === '1') return build(opt('--arch') || process.env.LLAMA_ARCH || process.arch, variant);
  const headers = { 'user-agent': 'vexyline-desktop-build', accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const arch = opt('--arch') || process.env.LLAMA_ARCH || process.arch;
  // Round 128: GitHub's list of the release — when it cannot be read (60 requests an hour without a
  // token: "API rate limit exceeded"), the file names are tried as they are spelled, without the list's
  // SHA-256. It used to stop with "no llama.cpp … build for linux/x64 (vulkan): " and an empty list.
  let assets = [];
  try {
    const r = await fetch(`https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/${LLAMA_TAG}`, { headers });
    const rel = await r.json();
    assets = rel.assets || [];
    if (!assets.length) console.warn(`GitHub's list of ${LLAMA_TAG} could not be read (${rel.message || `HTTP ${r.status}`}) — trying the file names directly`);
  } catch (e) { console.warn(`GitHub's list could not be read (${e.message}) — trying the file names directly`); }
  const names = assets.length ? assets.map(a => a.name) : guessNames(LLAMA_TAG, process.platform, arch, variant);
  const tryNames = assets.length ? [pickAsset(names, process.platform, arch, variant)].filter(Boolean) : names;
  if (!tryNames.length) throw new Error(`no llama.cpp ${LLAMA_TAG} build for ${process.platform}/${arch} (${variant})${assets.length ? `: ${names.join(', ')}` : ''}${process.platform === 'darwin' && arch === 'x64' ? ' — Intel Macs: npm run llama -- --build, or brew install llama.cpp' : ''}`);
  let res = null; let name = null;
  for (const n of tryNames) {
    const r = await fetch(`https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_TAG}/${n}`, { headers: { 'user-agent': headers['user-agent'] } });
    if (r.ok) { res = r; name = n; break; }
  }
  if (!res) throw new Error(`no llama.cpp ${LLAMA_TAG} download for ${process.platform}/${arch} (${variant}) — tried ${tryNames.join(', ')}`);
  const asset = assets.find(a => a.name === name) || {};
  console.log(`llama.cpp ${LLAMA_TAG}: ${name}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const want = String(asset.digest || '').replace(/^sha256:/, '');
  if (!want) console.warn('(no SHA-256 to check against: GitHub\'s list was not read)');
  if (want) {
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    if (got !== want) throw new Error(`SHA-256 differs: ${got} ≠ ${want}`);
    console.log('✓ SHA-256');
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llama-'));
  const file = path.join(tmp, name);
  fs.writeFileSync(file, buf);
  const out = path.join(tmp, 'x');
  fs.mkdirSync(out);
  if (name.endsWith('.zip') && process.platform !== 'win32') execFileSync('unzip', ['-q', file, '-d', out]);
  else execFileSync('tar', ['-xf', file, '-C', out]);
  copyFrom(out);
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message || e); process.exit(1); });
