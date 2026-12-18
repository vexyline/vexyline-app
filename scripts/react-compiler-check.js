#!/usr/bin/env node
/**
 * npm run compiler:check — what the React Compiler (enabled in app.json:
 * experiments.reactCompiler) optimizes in THIS project, and why it skips the
 * rest. A skipped function is left exactly as written (safe); this tells you
 * where a small rewrite would let it memoize more. Uses the project's own
 * @babel/core and babel-plugin-react-compiler (shipped with babel-preset-expo).
 */
const fs = require('fs');
const path = require('path');

let babel; let compilerPath;
try {
  babel = require('@babel/core');
  compilerPath = require.resolve('babel-plugin-react-compiler');
} catch {
  console.error('Needs @babel/core and babel-plugin-react-compiler (run npm install).');
  process.exit(1);
}
const ROOT = path.join(__dirname, '..', 'src');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'generated' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const stats = { compiled: 0, skipped: 0 }; const reasons = {}; const byFile = {};
for (const f of walk(ROOT)) {
  const src = fs.readFileSync(f, 'utf8');
  if (!/from 'react'|use[A-Z]\w*\(/.test(src)) continue;
  try {
    babel.transformSync(src, {
      filename: f, babelrc: false, configFile: false,
      presets: [[require.resolve('@babel/preset-react')]],
      plugins: [[compilerPath, { target: '19', logger: { logEvent(file, e) {
        if (e.kind === 'CompileSuccess') stats.compiled += 1;
        if (e.kind === 'CompileError') {
          stats.skipped += 1;
          const r = String(e.detail?.reason || e.detail?.options?.reason || e.detail).split('\n')[0].slice(0, 100);
          reasons[r] = (reasons[r] || 0) + 1;
          const rel = path.relative(ROOT, file); byFile[rel] = (byFile[rel] || 0) + 1;
        }
      } } }]],
    });
  } catch (e) { /* a file the preset can't parse: skipped */ }
}
console.log(`React Compiler: ${stats.compiled} components/hooks optimized, ${stats.skipped} left as written`);
console.log('\nWhy some are left as written:');
Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([r, n]) => console.log(`  ${String(n).padStart(4)}  ${r}`));
console.log('\nFiles with the most:');
Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([f, n]) => console.log(`  ${String(n).padStart(4)}  ${f}`));
