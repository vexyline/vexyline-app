#!/usr/bin/env node
/**
 * THE VERSION IS THE ROUND (round 192). "Time to start changing versions between rounds … so they are
 * displayed differently": every build said 0.9.0 (the phone app, the web app's About, the desktop app —
 * whose updater then never saw a newer version — and the host said 0.1.0). Now a round's version is
 * MAJOR.MINOR.<round>: round 192 is 0.9.192. The round is the PATCH, not the MINOR: Windows installers
 * (MSI) allow at most 255 for major and minor, 65535 for the patch.
 *
 *   npm run set-version -- 193            # 0.9.193 everywhere
 *   npm run set-version -- 193 --series 1.0   # 1.0.193 (a new series: say it once)
 *   npm run set-version -- --check        # all the same? (exit 1 if not)
 *
 * Where it is written: package.json (+ lock), app.json (Android versionName / iOS version), the desktop
 * app (package.json + lock, tauri.conf.json, Cargo.toml + Cargo.lock) and, when present, the host
 * (server/Cargo.toml's workspace version + Cargo.lock) — the host's /v1/instance says it too. Files a
 * folder does not have (the public app has no server/) are skipped. Text is replaced in place: the
 * files keep their formatting. Android's versionCode stays EAS's (remote, auto-incremented).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every place, as [file, pattern whose group 2 is the version]. */
export const PLACES = [
  ['package.json', /^(  "version": ")([^"]+)(")/m],
  ['package-lock.json', /^(  "version": ")([^"]+)(")/m],
  ['package-lock.json', /("packages": \{\n    "": \{\n(?:      (?!"version")[^\n]*\n)*      "version": ")([^"]+)(")/],
  ['app.json', /^(    "version": ")([^"]+)(")/m],
  ['desktop/package.json', /^(  "version": ")([^"]+)(")/m],
  ['desktop/package-lock.json', /^(  "version": ")([^"]+)(")/m],
  ['desktop/package-lock.json', /("packages": \{\n    "": \{\n(?:      (?!"version")[^\n]*\n)*      "version": ")([^"]+)(")/],
  ['desktop/src-tauri/tauri.conf.json', /^(  "version": ")([^"]+)(")/m],
  ['desktop/src-tauri/Cargo.toml', /(\[package\]\n(?:(?!version)[^\n]*\n)*version = ")([^"]+)(")/],
  ['desktop/src-tauri/Cargo.lock', /(name = "vexyline-desktop"\nversion = ")([^"]+)(")/],
  ['server/Cargo.toml', /(\[workspace\.package\]\n(?:(?!version)[^\n]*\n)*version = ")([^"]+)(")/],
  ['server/Cargo.lock', /(name = "vexyline-ml"\nversion = ")([^"]+)(")/],
  ['server/Cargo.lock', /(name = "vexyline-protocol"\nversion = ")([^"]+)(")/],
  ['server/Cargo.lock', /(name = "vexyline-server"\nversion = ")([^"]+)(")/],
];

/** "0.9" + 192 → "0.9.192". Pure — tested. */
export function versionOf(series, round) {
  if (!/^\d{1,3}\.\d{1,3}$/.test(String(series))) throw new Error(`a series is MAJOR.MINOR (got "${series}")`);
  const [ma, mi] = String(series).split('.').map(Number);
  if (ma > 255 || mi > 255) throw new Error('major and minor are at most 255 (Windows installers)');
  const r = Number(round);
  if (!Number.isInteger(r) || r < 1 || r > 65535) throw new Error(`a round is a whole number from 1 to 65535 (got "${round}")`);
  return `${ma}.${mi}.${r}`;
}

/** What each place says now: [{ file, version }] (places a folder lacks are left out). */
export function readVersions(root) {
  const out = [];
  for (const [file, re] of PLACES) {
    const p = path.join(root, file);
    if (!fs.existsSync(p)) continue;
    const m = re.exec(fs.readFileSync(p, 'utf8'));
    out.push({ file, version: m ? m[2] : null });
  }
  return out;
}

/** Write `version` into every place the folder has. → the files changed. */
export function writeVersion(root, version) {
  const changed = new Set();
  const byFile = new Map();
  for (const [file, re] of PLACES) {
    const p = path.join(root, file);
    if (!fs.existsSync(p)) continue;
    let text = byFile.get(file) ?? fs.readFileSync(p, 'utf8');
    if (!re.test(text)) throw new Error(`${file}: its version was not found`);
    const next = text.replace(re, (all, a, _v, b) => `${a}${version}${b}`);
    if (next !== text) changed.add(file);
    byFile.set(file, next);
  }
  for (const [file, text] of byFile) fs.writeFileSync(path.join(root, file), text);
  return [...changed];
}

function main(argv) {
  const root = path.resolve(argv.includes('--root') ? argv[argv.indexOf('--root') + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const now = readVersions(root);
  if (argv.includes('--check')) {
    const all = [...new Set(now.map((x) => x.version))];
    if (all.length === 1 && all[0]) { console.log(`[version] ${all[0]} in ${now.length} places`); return 0; }
    for (const x of now) console.log(`  ${x.file}: ${x.version ?? '(not found)'}`);
    console.log('[version] not the same everywhere — npm run set-version -- <round>');
    return 1;
  }
  const round = argv.find((a, i) => /^\d+$/.test(a) && argv[i - 1] !== '--root');
  if (!round) { console.log('usage: npm run set-version -- <round> [--series MAJOR.MINOR] | --check'); return 2; }
  const pkg = now.find((x) => x.file === 'package.json')?.version || '0.9.0';
  const series = argv.includes('--series') ? argv[argv.indexOf('--series') + 1] : pkg.split('.').slice(0, 2).join('.');
  const version = versionOf(series, round);
  const changed = writeVersion(root, version);
  console.log(`[version] ${version}${changed.length ? ` — ${changed.join(', ')}` : ' (already)'}`);
  return 0;
}

// Run as a command only (a spec that imports it is bundled into one file: import.meta.url is the spec's).
if (process.argv[1] && path.basename(process.argv[1]) === 'version.mjs') process.exitCode = main(process.argv.slice(2));
