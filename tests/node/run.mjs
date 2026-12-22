/**
 * Runs the data-layer and provider tests on Node, against real SQLite
 * (node:sqlite, FTS5 included) and a fake streaming XMLHttpRequest.
 *
 *   npm run test:node                      every spec
 *   npm run test:changed                   only the specs your changes reach (round 194)
 *   node tests/node/run.mjs --changed=<rev> …reached by what changed since <rev> (and not committed)
 *   node tests/node/run.mjs --list --changed   which ones, and why — without running them
 *   VEXY_TEST=round190.test.mjs node tests/node/run.mjs   one spec
 *
 * Round 194 ("suites you run take a long time … run it partly … do it wisely"):
 *  - specs run SIDE BY SIDE (VEXY_JOBS or --jobs, default: the processors, at most 4), the slowest first
 *    (times from the last run); the specs that start the real host run after them, one at a time;
 *  - a spec's output is printed whole when it ends; every spec runs, the failures are listed at the end
 *    (--bail stops at the first); a spec gets 10 minutes (VEXY_SPEC_TIMEOUT, seconds);
 *  - --changed picks the specs that read what changed: the files their bundle is made of (esbuild's
 *    list, kept in .out/deps.json), the repository paths named in their text, the host's sources for the
 *    specs that start it. A change to the runner, its stubs or the packages runs everything.
 *
 * The app modules are bundled with esbuild; native packages are replaced by
 * the stubs in ./stubs (expo-sqlite → node:sqlite with the same async API).
 * Requires Node 22+.
 *
 * db.test.mjs includes a small RETRIEVAL QUESTION SET over docs/vexy. When you
 * edit the manual or the chunker, keep it passing — and add a question for
 * every page you write. It is the cheapest evaluation you will ever have.
 */
import * as esbuild from 'esbuild';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { namedPaths as named, reaches, runsAll, startsHostText } from './select.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = path.join(here, 'stubs');
const out = path.join(here, '.out');
const map = {
  'expo-document-picker': `${S}/document-picker.js`,
  '@shopify/react-native-skia': `${S}/skia.js`,
  'expo-sqlite': `${S}/expo-sqlite.js`, 'react-native': `${S}/rn.js`, 'expo-secure-store': `${S}/secure.js`,
  'expo-file-system': `${S}/expo-file-system.js`,
  'expo-image': `${S}/expo-image.js`,
  'react-native-webview': `${S}/expo-media.js`,
  'expo-navigation-bar': `${S}/expo-media.js`,
  'expo-screen-orientation': `${S}/expo-media.js`,
  'expo-video': `${S}/expo-media.js`,
  'expo-status-bar': `${S}/expo-media.js`,
  'expo-file-system/legacy': `${S}/fs-legacy.js`,
  'expo-sharing': `${S}/expo-media.js`,
  'expo-constants': `${S}/expo-constants.js`,
  'expo-crypto': `${S}/expo-crypto.js`,
  'expo-video-thumbnails': `${S}/expo-media.js`,
  'expo-audio': `${S}/expo-audio.js`,
  'expo-audio/build/index': `${S}/expo-audio.js`,   // round 137: the web shim wraps the real one
  'react-native-executorch': `${S}/executorch-native.js`,
  '@expo/vector-icons': `${S}/ui.js`,
  // Round 118: one family per import (the barrel shipped all 19 icon fonts).
  '@expo/vector-icons/Feather': `${S}/icon.js`,
  '@expo/vector-icons/Ionicons': `${S}/icon.js`,
  'react-native-gesture-handler': `${S}/ui.js`,
  'react-native-reanimated': `${S}/ui.js`,
  'expo-clipboard': `${S}/ui.js`,
  'react-redux': `${S}/ui.js`,
  'i18n-js': `${S}/i18n.js`,
  'expo-localization': `${S}/i18n.js`,
  'react-native-safe-area-context': `${S}/ui.js`,
  'expo-speech': `${S}/expo-speech.js`,
  'expo-local-authentication': `${S}/expo-media.js`,
  'expo-haptics': `${S}/expo-media.js`,
  'expo-image-manipulator': `${S}/expo-media.js`,
  'expo-image-picker': `${S}/expo-media.js`,
  'expo-modules-core': `${S}/expo-modules-core.js`,
  'react-native-webrtc': `${S}/expo-media.js`,
  '@react-navigation/native': `${S}/ui.js`,
  '@react-native-async-storage/async-storage': `${S}/async-storage.js`,
};

const testNames = process.env.VEXY_TEST
  ? [process.env.VEXY_TEST]
  : ['db.test.mjs', 'llm.test.mjs', 'documents.test.mjs', 'jobs.test.mjs', 'tools.test.mjs', 'audio.test.mjs', 'network.test.mjs', 'smart.test.mjs', 'vision.test.mjs', 'fixes.test.mjs', 'context.test.mjs', 'maps.test.mjs', 'identity.test.mjs', 'continuation.test.mjs', 'agent.test.mjs', 'codeIndex.test.mjs', 'tasks.test.mjs', 'routing.test.mjs', 'images.test.mjs', 'files.test.mjs', 'core.test.mjs', 'mcp.test.mjs'];
// A test file missing from the list above still runs (it was easy to forget one).
if (!process.env.VEXY_TEST) {
  for (const f of fs.readdirSync(here).filter(n => n.endsWith('.test.mjs')).sort()) if (!testNames.includes(f)) testNames.push(f);
}
// (The public app repository carries only the tests that need nothing private — round 104.)
for (let i = testNames.length - 1; i >= 0; i--) if (!fs.existsSync(path.join(here, testNames[i]))) testNames.splice(i, 1);
const repo = path.resolve(here, '../..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return null;
  return args[i].includes('=') ? args[i].slice(args[i].indexOf('=') + 1) : true;
};
const JOBS = Math.max(1, Number(process.env.VEXY_JOBS || opt('jobs')) || Math.min(4, os.cpus().length || 1));
const SPEC_MS = (Number(process.env.VEXY_SPEC_TIMEOUT) || 600) * 1000;
const BAIL = !!(process.env.VEXY_BAIL || opt('bail'));
fs.mkdirSync(out, { recursive: true });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')); } catch { return d; } };
const deps = readJson('deps.json', {});
const times = readJson('times.json', {});

/** Bundles one spec; → the repository files it is made of (esbuild's list). */
async function bundle(name) {
  const outfile = path.join(out, name);
  const r = await esbuild.build({
    entryPoints: [path.join(here, name)], bundle: true, platform: 'node', format: 'esm', outfile, metafile: true,
    loader: { '.js': 'jsx', '.mp3': 'empty', '.wav': 'empty', '.png': 'empty', '.wasm': 'empty' }, logLevel: 'error', define: { __DEV__: 'false' },
    plugins: [{ name: 'stubs', setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => {
        if (map[a.path]) return { path: map[a.path] };
        if (/executorchService$/.test(a.path)) return { path: `${S}/et.js` };
        if (a.importer.endsWith('translationService.js') && a.path === '../store') return { path: `${S}/app-store.js` };
        if (/mlkitTranslationService$/.test(a.path)) return { path: `${S}/mlkit.js` };
        if (/(^|\/)i18n(\/(index|useT))?$/.test(a.path)) return { path: `${S}/i18n.js` };
        if (/features\/notebook\/(renderers|artifactKind)$/.test(a.path)) return { path: `${S}/notebook.js` };
        return undefined;
      });
    } }],
  });
  const inputs = Object.keys(r.metafile.inputs).map((p) => path.relative(repo, path.resolve(p))).filter((p) => !p.startsWith('..') && !p.includes('node_modules/'));
  deps[name] = { ...(deps[name] || {}), inputs, sum: sumOf(name) };
  return outfile;
}
const sumOf = (name) => crypto.createHash('sha1').update(fs.readFileSync(path.join(here, name))).digest('hex').slice(0, 12);

function changedFiles(base) {
  const git = (...a) => execFileSync('git', a, { cwd: repo }).toString().split('\n').filter(Boolean);
  const list = new Set([...git('diff', '--name-only', base === true ? 'HEAD' : base), ...git('ls-files', '--others', '--exclude-standard')]);
  return [...list];
}

// ── which specs ──
let chosen = testNames;
const why = new Map();
if ((opt('changed') || typeof opt('files') === 'string') && !process.env.VEXY_TEST) {
  // --files=a,b: these files instead of git's list ("what would this change run?").
  const changed = typeof opt('files') === 'string' ? opt('files').split(',').filter(Boolean) : changedFiles(opt('changed'));
  if (changed.some(runsAll)) {
    console.log(`── ${changed.filter(runsAll).join(', ')} changed: every spec`);
  } else {
    // Specs never bundled (or edited since) are bundled now to know what they are made of.
    const stale = testNames.filter((n) => !deps[n]?.inputs || deps[n].sum !== sumOf(n));
    for (let i = 0; i < stale.length; i += 8) await Promise.all(stale.slice(i, i + 8).map(bundle));
    chosen = testNames.filter((n) => {
      const text = fs.readFileSync(path.join(here, n), 'utf8');
      const all = [`tests/node/${n}`, ...(deps[n]?.inputs || []), ...named(text, (p) => fs.existsSync(path.join(repo, p)))];
      const hit = changed.find((c) => all.some((d) => reaches(c, d)));
      if (hit) why.set(n, hit);
      return !!hit;
    });
    console.log(`── ${changed.length} file(s) changed → ${chosen.length} of ${testNames.length} specs`);
  }
}
if (process.env.VEXY_FROM) { const at = chosen.indexOf(process.env.VEXY_FROM); if (at > 0) chosen = chosen.slice(at); }
if (opt('list')) {
  for (const n of chosen) console.log(`  ${n}${why.has(n) ? `  ← ${why.get(n)}` : ''}`);
  fs.writeFileSync(path.join(out, 'deps.json'), JSON.stringify(deps));
  process.exit(0);
}

// The specs that start the real host run alone, after the others (their timings are sensitive).
const startsHost = (n) => startsHostText(fs.readFileSync(path.join(here, n), 'utf8'));
const alone = chosen.filter(startsHost);
const together = chosen.filter((n) => !alone.includes(n)).sort((a, b) => (times[b] || 0) - (times[a] || 0));

const failed = [];
const started = Date.now();
async function runOne(name) {
  const t0 = Date.now();
  let outfile;
  try { outfile = await bundle(name); } catch (e) { failed.push(name); console.log(`\n── ${name}\n${e.message}`); return; }
  const res = await new Promise((resolve) => {
    const c = spawn(process.execPath, ['--no-warnings', outfile], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    c.stdout.on('data', (d) => { text += d; });
    c.stderr.on('data', (d) => { text += d; });
    const timer = setTimeout(() => { text += `\n✗ still running after ${SPEC_MS / 1000} s — stopped\n`; c.kill('SIGKILL'); }, SPEC_MS);
    c.on('close', (code) => { clearTimeout(timer); resolve({ code, text }); });
  });
  const secs = (Date.now() - t0) / 1000;
  times[name] = Math.round(secs * 10) / 10;
  console.log(`\n── ${name}  (${secs.toFixed(1)} s)\n${res.text.replace(/\n+$/, '')}`);
  if (res.code !== 0) { failed.push(name); console.log(`✗ ${name} failed (exit ${res.code})`); }
}
async function pool(list, n) {
  let i = 0;
  const lane = async () => { while (i < list.length && !(BAIL && failed.length)) await runOne(list[i++]); };
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, lane));
}
await pool(together, JOBS);
await pool(alone, 1);
fs.writeFileSync(path.join(out, 'deps.json'), JSON.stringify(deps));
fs.writeFileSync(path.join(out, 'times.json'), JSON.stringify(times));
const took = Math.round((Date.now() - started) / 1000);
console.log(`\n${failed.length ? '✗' : '✓'} ${chosen.length - failed.length} of ${chosen.length} specs passed in ${Math.floor(took / 60)} min ${took % 60} s (${JOBS} at a time${alone.length ? `, ${alone.length} with the host one by one` : ''})`);
if (failed.length) { console.log(`✗ failed: ${failed.join(', ')}`); process.exitCode = 1; }
