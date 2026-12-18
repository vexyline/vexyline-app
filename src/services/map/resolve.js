/**
 * Where an import points, inside the project: a file, an external package,
 * or nothing (an unresolved relative path is never guessed).
 *
 *   resolveImport(path, language, imp, fileSet) → [{ file?, pkg?, imported, local }]
 *
 * One result per bound name, because in Python (`from . import util`) and
 * Rust (`use crate::{db, model::Index}`) the same statement can bind whole
 * modules and single items from different files.
 */
const JS_EXT = ['', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '/index.js', '/index.ts', '/index.tsx', '/index.jsx'];

const dirOf = (p) => (p.includes('/') ? p.split('/').slice(0, -1).join('/') : '');
const join = (...parts) => parts.filter(Boolean).join('/');

function normalize(base, rel) {
  const out = base ? base.split('/') : [];
  for (const part of rel.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

// Project-root aliases: App entries import their modules as "@app/src/…"
// (an import map, no bundler); "@/…" and "~/…" are the usual src/ aliases.
const ALIASES = [['@app/', ''], ['@/', 'src/'], ['~/', 'src/']];

export function resolveJs(fromPath, spec, fileSet) {
  const alias = ALIASES.find(([a]) => spec.startsWith(a));
  if (alias) {
    const joined = normalize('', alias[1] + spec.slice(alias[0].length));
    return JS_EXT.map(ext => joined + ext).find(p => fileSet.has(p)) || null;
  }
  if (spec.startsWith('/')) {
    const joined = normalize('', spec.slice(1));
    return JS_EXT.map(ext => joined + ext).find(p => fileSet.has(p)) || null;
  }
  if (!spec.startsWith('.')) return null;
  const joined = normalize(dirOf(fromPath), spec);
  return JS_EXT.map(ext => joined + ext).find(p => fileSet.has(p)) || null;
}

const packageOf = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split(/[/:.]/)[0]);

/** Python module path ('.db', 'pkg.mod', '..models') → file. */
export function resolvePy(fromPath, source, fileSet) {
  const dots = (/^\.+/.exec(source) || [''])[0].length;
  const rest = source.slice(dots).split('.').filter(Boolean).join('/');
  const candidates = [];
  if (dots) {
    let base = dirOf(fromPath);
    for (let i = 1; i < dots; i++) base = dirOf(base);
    candidates.push(rest ? join(base, `${rest}.py`) : null, join(base, rest, '__init__.py'));
  } else {
    // Absolute: from the project root, and from the importing file's top folder (src/ layouts).
    const top = fromPath.includes('/') ? fromPath.split('/')[0] : '';
    for (const root of ['', top, 'src']) candidates.push(join(root, `${rest}.py`), join(root, rest, '__init__.py'));
  }
  return candidates.find(c => c && fileSet.has(c)) || null;
}

/** The directory a Rust file's child modules live in. */
function rustModuleDir(path) {
  const name = path.split('/').pop();
  if (['lib.rs', 'main.rs', 'mod.rs'].includes(name)) return dirOf(path);
  return join(dirOf(path), name.replace(/\.rs$/, ''));
}

function rustCrateRoot(path, fileSet) {
  let dir = dirOf(path);
  for (;;) {
    if (fileSet.has(join(dir, 'lib.rs')) || fileSet.has(join(dir, 'main.rs'))) return dir;
    if (!dir) return null;
    dir = dirOf(dir);
  }
}

const rustFile = (dir, parts, fileSet) => {
  if (!parts.length) return null;
  return [join(dir, `${parts.join('/')}.rs`), join(dir, ...parts, 'mod.rs')].find(c => fileSet.has(c)) || null;
};

/** Rust path segments → { base dir, rest } or a package name. */
function rustBase(fromPath, segs, fileSet) {
  const [head, ...rest] = segs;
  if (head === 'crate') { const root = rustCrateRoot(fromPath, fileSet); return root == null ? null : { dir: root, rest }; }
  if (head === 'self') return { dir: rustModuleDir(fromPath), rest };
  if (head === 'super') return { dir: dirOf(rustModuleDir(fromPath)), rest };
  // `use util::x` where `mod util;` is a sibling module of this file.
  const sibling = rustFile(rustModuleDir(fromPath), [head], fileSet);
  if (sibling) return { dir: rustModuleDir(fromPath), rest: segs };
  return { pkg: head };
}

export function resolveImport(fromPath, language, imp, fileSet) {
  const names = imp.names?.length ? imp.names : [{ imported: '*', local: '' }];
  if (language === 'javascript' || language === 'typescript') {
    const file = resolveJs(fromPath, imp.source, fileSet);
    if (file) return names.map(n => ({ file, ...n }));
    // A missing relative or aliased module is unresolved (never a package).
    if (imp.source.startsWith('.') || imp.source.startsWith('@app/')) return names.map(n => ({ ...n }));
    return names.map(n => ({ pkg: packageOf(imp.source), ...n }));
  }
  if (language === 'python') {
    return names.map((n) => {
      // `from . import util` / `from pkg import mod`: the name may be a module.
      if (n.imported !== '*') {
        const asModule = resolvePy(fromPath, `${imp.source}${imp.source.endsWith('.') ? '' : '.'}${n.imported}`, fileSet);
        if (asModule) return { file: asModule, imported: '*', local: n.local };
      }
      const file = resolvePy(fromPath, imp.source, fileSet);
      if (file) return { file, ...n };
      return imp.source.startsWith('.') ? { ...n } : { pkg: imp.source.split('.')[0], ...n };
    });
  }
  if (language === 'rust') {
    if (imp.kind === 'mod') {
      const file = rustFile(rustModuleDir(fromPath), [imp.source], fileSet);
      return [{ file, imported: '*', local: imp.source }];
    }
    const segs = imp.source.split('::').filter(Boolean);
    return names.map((n) => {
      const base = rustBase(fromPath, segs, fileSet);
      if (!base) return { ...n };
      if (base.pkg) return { pkg: base.pkg, ...n };
      // The leaf may itself be a module (`use crate::db;`) or an item in one.
      if (n.imported !== '*') {
        const asModule = rustFile(base.dir, [...base.rest, n.imported], fileSet);
        if (asModule) return { file: asModule, imported: '*', local: n.local };
      }
      const file = base.rest.length ? rustFile(base.dir, base.rest, fileSet)
        : ['lib.rs', 'main.rs', 'mod.rs'].map(f => join(base.dir, f)).find(f => fileSet.has(f)) || null;
      return file ? { file, ...n } : { ...n };
    });
  }
  return [];
}
