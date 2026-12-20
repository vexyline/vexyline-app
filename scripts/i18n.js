#!/usr/bin/env node
/**
 * Translations, with the CODE as the source of English.
 *
 *   npm run i18n          write src/i18n/locales/en/*.json from the fallbacks
 *                         in t('key', 'English') / tr(...) calls; report
 *   npm run i18n:check    fail if a call has no fallback, a key has two
 *                         different English texts, or en/*.json is stale
 *
 * The report lists coverage per language (keys translated / keys used) and
 * dynamic keys (built at runtime, e.g. t(`x.${kind}`, …)) — those can't be
 * extracted and keep their fallbacks. To add a language: copy en/, translate.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const SRC = path.join(root, 'src');
const LOC = path.join(SRC, 'i18n/locales');
const check = process.argv.includes('--check');

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return ['generated', 'i18n'].includes(e.name) ? [] : walk(p);
  return p.endsWith('.js') ? [p] : [];
});

// t('key', 'text') / tr("key", "text") / t('key', `text`) — literal key and fallback.
const CALL = /\b(?:t|tr|tx)\(\s*'([a-zA-Z][\w.]+)'\s*,\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\$])*)`)/g;
const BARE = /\b(?:t|tr|tx)\(\s*'([a-zA-Z][\w.]+)'\s*\)/g;
const DYNAMIC = /\b(?:t|tr|tx)\(\s*`[^`]*\$\{/g;

const keys = new Map();     // key -> { text, where }
const conflicts = [];
const bare = [];
let dynamic = 0;
// App.js too (round 73): the boot screens, 'open in another tab' and 'couldn't open the database'.
for (const f of [...walk(SRC), path.join(root, 'App.js')]) {
  const src = fs.readFileSync(f, 'utf8');
  const rel = path.relative(root, f);
  for (const m of src.matchAll(CALL)) {
    const key = m[1];
    // eslint-disable-next-line no-eval
    const text = (m[2] ?? m[3] ?? m[4]).replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');
    const prev = keys.get(key);
    if (prev && prev.text !== text) conflicts.push(`${key}: "${prev.text}" (${prev.where}) vs "${text}" (${rel})`);
    else if (!prev) keys.set(key, { text, where: rel });
  }
  for (const m of src.matchAll(BARE)) bare.push(`${m[1]} (${rel})`);
  dynamic += (src.match(DYNAMIC) || []).length;
}

// The SERVER's texts (errors, emails): their keys and English come from the
// protocol crate (src/generated/protocol.js, SERVER_MESSAGES) — translated
// here like any app text (namespace "server"); the server reads the same files.
{
  const gen = path.join(SRC, 'generated/protocol.js');
  const m = fs.existsSync(gen) && /export const SERVER_MESSAGES = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(gen, 'utf8'));
  if (m) {
    // eslint-disable-next-line no-new-func
    const obj = Function(`return (${m[1]});`)();
    for (const [key, text] of Object.entries(obj)) if (!keys.has(key)) keys.set(key, { text, where: 'src/generated/protocol.js' });
  }
}

// en/*.json, one file per namespace (the key's first part).
const byNs = {};
for (const [key, { text }] of [...keys.entries()].sort()) {
  const [ns, ...rest] = key.split('.');
  if (!rest.length) continue;
  byNs[ns] = byNs[ns] || {};
  let node = byNs[ns];
  rest.forEach((part, i) => {
    if (i === rest.length - 1) { if (typeof node[part] !== 'object') node[part] = text; }
    else { if (typeof node[part] !== 'object') node[part] = {}; node = node[part]; }
  });
}

const flat = (o, pre = '') => Object.entries(o || {}).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${pre}${k}.`) : [`${pre}${k}`]));
const localeKeys = (lang) => {
  const dir = path.join(LOC, lang);
  if (!fs.existsSync(dir)) return new Set();
  return new Set(fs.readdirSync(dir).filter(f => f.endsWith('.json')).flatMap((f) => {
    const ns = f.slice(0, -5);
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    return flat(Object.keys(data).length === 1 && data[ns] ? data[ns] : data).map(k => `${ns}.${k}`);
  }));
};

const problems = [];
// A template fallback with ${…} can't be translated (the extractor can't read it,
// and a translation couldn't carry the value): use '… {{name}} …', { name }.
const TPL = /\b(?:t|tr|tx)\(\s*'[\w.]+'\s*,\s*`[^`]*\$\{/g;
const tplHits = [...walk(SRC), path.join(root, 'App.js')].flatMap(f => (fs.readFileSync(f, 'utf8').match(TPL) || []).map(() => path.relative(root, f)));
if (tplHits.length) problems.push(`${tplHits.length} translation(s) with a \`…\${value}…\` fallback (use '… {{value}} …', { value }):\n  ${[...new Set(tplHits)].join('\n  ')}`);
if (bare.length) problems.push(`${bare.length} call(s) without an English fallback:\n  ${bare.slice(0, 20).join('\n  ')}`);
if (conflicts.length) problems.push(`${conflicts.length} key(s) with two different English texts:\n  ${conflicts.slice(0, 20).join('\n  ')}`);
// Round 161: a key that is a text AND a group (goals.when and goals.when.above) — one JSON file can't hold
// both, so the text was never translated (it showed in English in every language).
{
  const all = [...keys.keys()].sort();
  const both = all.filter((k, i) => all.slice(i + 1).some(o => o.startsWith(`${k}.`)));
  if (both.length) problems.push(`${both.length} key(s) both a text and a group of keys (rename the text, e.g. …Label):\n  ${both.slice(0, 20).join('\n  ')}`);
}

// Stale check / write.
let stale = false;
for (const [ns, data] of Object.entries(byNs)) {
  const file = path.join(LOC, 'en', `${ns}.json`);
  const want = `${JSON.stringify(data, null, 2)}\n`;
  const have = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (have !== want) {
    stale = true;
    if (!check) fs.writeFileSync(file, want);
  }
}
if (check && stale) problems.push('src/i18n/locales/en is out of date — run `npm run i18n`.');

const used = [...keys.keys()];
console.log(`[i18n] ${used.length} keys with English in code · ${dynamic} dynamic call(s) (keep their fallbacks)`);
// Only language FOLDERS (registry.json and the generated loaders live here too).
for (const lang of fs.readdirSync(LOC, { withFileTypes: true }).filter(e => e.isDirectory() && e.name !== 'en').map(e => e.name)) {
  const have = localeKeys(lang);
  const n = used.filter(k => have.has(k)).length;
  console.log(`[i18n] ${lang}: ${n}/${used.length} translated (${Math.round((100 * n) / Math.max(1, used.length))}%) — the rest shows English`);
}
if (!check && stale) console.log('[i18n] en/*.json regenerated from the code');
// A NEW namespace (a new key prefix) must reach the app: refresh the loaders too.
{
  const gen = fs.readFileSync(path.join(LOC, 'loaders.generated.js'), 'utf8');
  const langs = fs.readdirSync(LOC, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
  const missing = fs.readdirSync(path.join(LOC, 'en')).filter(f => f.endsWith('.json')
    && (!gen.includes(`./en/${f}'`) || langs.some(l => !fs.existsSync(path.join(LOC, l, f)))));
  if (missing.length) {
    if (check) problems.push(`namespaces not loaded: ${missing.join(', ')} — run \`npm run i18n\`.`);
    else { require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'i18n-tools.js'), 'files'], { stdio: 'inherit' }); }   // every language's files + the loaders
  }
}
if (problems.length) {
  console.error(`\n[i18n] ${problems.join('\n\n[i18n] ')}`);
  if (check) process.exit(1);
}
