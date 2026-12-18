#!/usr/bin/env node
/**
 * translate-patch.js
 *
 * Populate or remove deeply-nested translation keys across locale files.
 *
 * FOLDER STRUCTURE EXPECTED:
 *   patches/
 *     common/          ← namespace folder (maps to i18n/locales/[locale]/common.json)
 *       en.json
 *       es.json
 *       pt.json
 *     room/
 *       en.json
 *       es.json
 *
 * USAGE:
 *   node scripts/translate-patch.js             # apply all patches (merge)
 *   node scripts/translate-patch.js --remove    # remove keys found in patches
 *   node scripts/translate-patch.js --dry       # preview changes only
 *   node scripts/translate-patch.js --ns room   # only process one namespace
 *
 * OUTPUT:
 *   Writes updated files to  i18n/locales/[locale]/[namespace].json
 */

const fs   = require('fs');
const path = require('path');

// ── Config ────────────────────────────────────────────────────────────────────
const PATCHES_DIR = path.resolve('patches');
const LOCALES_DIR = path.resolve('i18n/locales');

const args       = process.argv.slice(2);
const DRY        = args.includes('--dry');
const REMOVE     = args.includes('--remove');
const NS_FILTER  = (() => { const i = args.indexOf('--ns'); return i !== -1 ? args[i + 1] : null; })();

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Deep-merge src into target (mutates target). */
function deepMerge(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof target[k] === 'object') {
      target[k] = deepMerge(target[k] || {}, v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

/** Remove keys that exist in `keys` from `target` (mutates target). */
function deepRemove(target, keys) {
  for (const [k, v] of Object.entries(keys)) {
    if (!(k in target)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof target[k] === 'object') {
      deepRemove(target[k], v);
      // Remove empty objects left behind
      if (Object.keys(target[k]).length === 0) delete target[k];
    } else {
      delete target[k];
    }
  }
  return target;
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) return {};
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch (e) { console.error(`  ✗ Parse error in ${filePath}:`, e.message); return null; }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function countLeaves(obj, depth = 0) {
  if (typeof obj !== 'object' || obj === null) return 1;
  return Object.values(obj).reduce((s, v) => s + countLeaves(v, depth + 1), 0);
}

// ── Main ──────────────────────────────────────────────────────────────────────

if (!fs.existsSync(PATCHES_DIR)) {
  console.error(`patches/ folder not found at ${PATCHES_DIR}`);
  process.exit(1);
}

const namespaces = fs.readdirSync(PATCHES_DIR)
  .filter(n => fs.statSync(path.join(PATCHES_DIR, n)).isDirectory())
  .filter(n => !NS_FILTER || n === NS_FILTER);

if (namespaces.length === 0) {
  console.log(NS_FILTER ? `No namespace "${NS_FILTER}" found in patches/.` : 'No namespaces found in patches/.');
  process.exit(0);
}

console.log(`\n${REMOVE ? '🗑  Removing' : '✚  Applying'} patches${DRY ? ' (DRY RUN)' : ''}...\n`);

let totalChanged = 0;

for (const ns of namespaces) {
  const nsDir = path.join(PATCHES_DIR, ns);
  const patchFiles = fs.readdirSync(nsDir).filter(f => f.endsWith('.json'));

  for (const patchFile of patchFiles) {
    const locale      = patchFile.replace('.json', '');
    const patchPath   = path.join(nsDir, patchFile);
    const targetPath  = path.join(LOCALES_DIR, locale, `${ns}.json`);

    const patch  = readJson(patchPath);
    const target = readJson(targetPath) ?? {};

    if (patch === null) continue; // parse error already logged

    const before = JSON.stringify(target);
    const updated = REMOVE ? deepRemove({ ...target }, patch) : deepMerge({ ...target }, patch);
    const after   = JSON.stringify(updated);

    const keyCount = countLeaves(patch);
    const changed  = before !== after;

    const status = changed ? (REMOVE ? '🗑' : '✚') : '·';
    console.log(`  ${status} [${ns}/${locale}]  ${keyCount} key(s)  →  ${targetPath}`);

    if (changed) {
      totalChanged++;
      if (!DRY) writeJson(targetPath, updated);
    }
  }
}

console.log(`\n${DRY ? '(dry run) ' : ''}Done. ${totalChanged} file(s) would be ${REMOVE ? 'modified by removal' : 'updated'}.`);
if (DRY) console.log('Run without --dry to apply changes.\n');
