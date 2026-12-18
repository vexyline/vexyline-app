#!/usr/bin/env node
/**
 * i18n audit: UI text that does NOT go through t() / tx() — it would never be
 * translated. Reports, per file, JSX text and literal labels:
 *   <Text>Save</Text>                         JSX text with letters
 *   placeholder="Search" · accessibilityLabel="Close" · title="…" · label="…"
 * Allowed: symbols and numbers (·, ×, 1/2), brand names listed below, and
 * lines marked `// i18n-ok`.
 *
 *   node scripts/i18n-audit.js           list
 *   node scripts/i18n-audit.js --check   exit 1 when anything is found (CI)
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const BRANDS = new Set(['Vexyline', 'Vexy', 'MCP', 'URL', 'PIN', 'OK', 'JSON', 'API', 'HTML', 'GB', 'MB', 'KB', 'GitHub', 'Authorization', 'App']);
// Example values in placeholders (addresses, keys, headers) are not UI text.
const EXAMPLE = /:\/\/|@|^[A-Z0-9_]{3,}$|^[\w.-]+\.(com|org|local|net)\b/;
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['generated', 'i18n'].includes(e.name)) walk(p); } else if (p.endsWith('.js')) files.push(p);
  }
}(SRC));

const JSX_TEXT = />\s*([A-Za-z][^<>{}]*?[A-Za-z][^<>{}]*?)\s*<\//g;
const PROP = /\b(placeholder|accessibilityLabel|title|label|confirmLabel|message)=["']([^"']*[A-Za-z]{2}[^"']*)["']/g;
const found = [];
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/i18n-ok|^\s*(\/\/|\*|\/\*)/.test(line)) return;
    for (const re of [JSX_TEXT, PROP]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line))) {
        const text = (m[2] || m[1]).trim();
        if (BRANDS.has(text) || /^[\W\d_]+$/.test(text) || EXAMPLE.test(text)) continue;
        if (/<title>/.test(line)) continue;   // a page template, not the app's UI
        if (/\$\{|=>|\(|\)|;/.test(text)) continue;   // code, not text
        found.push(`${path.relative(path.join(__dirname, '..'), f)}:${i + 1}  ${text.slice(0, 70)}`);
      }
    }
  });
}
if (found.length) console.log(found.join('\n'));
console.log(`[i18n-audit] ${found.length} untranslated UI text(s) in ${files.length} files`);
if (process.argv.includes('--check') && found.length) process.exit(1);
