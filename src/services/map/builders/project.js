import { termNode, termId, termKey, isName, proseTerms } from '../terms';
import { sha256 } from '../../security/sha256';
import { indexCodeJs, indexCode, languageOf } from '../../core/codeIndex';
import { resolveImport } from '../resolve';

/**
 * Project map: files in → nodes and edges out. Pure (no storage), so it is
 * reusable (a zip today, a folder or repo later) and testable.
 *
 *   project ─contains→ dir ─contains→ file ─contains→ symbol ─contains→ method / inner function
 *   file ─imports→ file              resolved import (JS/TS, Python, Rust `use`/`mod`)
 *   file ─imports_name→ export       the exact name a file binds from another file
 *   file ─uses→ package              external dependency (shared package node)
 *   file ─exports→ export ─aliases→ symbol | export (re-export)
 *   symbol|file ─calls→ symbol | export        resolved call / `new` / JSX use
 *   symbol|file ─references→ symbol | export   a binding used without a call
 *   symbol ─defines→ term ←calls─ symbol       by-name links (cross-map, unresolved calls)
 *
 * EXPORT NODES are the stable cross-file anchors: `export:<path>#<name>` is
 * known to an importing file without parsing the target, and owned by the
 * target. Rename the function and its export node goes with it; the
 * importer's edge then dangles — "this import no longer resolves", which
 * code_context reports instead of guessing.
 *
 * PER-FILE BY DESIGN: fileGraph(path) produces ONLY rows owned by that file,
 * so an edit re-runs it for one file (db/maps.replaceOwned), and a full
 * import is skeleton + fileGraph for every file — the same function.
 *
 * PARSING: the code index (services/core/codeIndex — the Rust core when it
 * is linked, its byte-identical JS port otherwise): exact ranges from
 * bracket/indent matching, signatures, doc comments, import bindings, and
 * calls attributed to the symbol they occur in. Markdown is by pattern.
 */

const MD = /\.(md|mdx|markdown)$/i;

const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const utf8Length = (value) => {
  let n = 0; const s = String(value);
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00) { n += 4; i += 1; }
    else n += 3;
  }
  return n;
};
const lineByte = (text, line) => utf8Length(String(text).split('\n').slice(0, Math.max(0, line - 1)).join('\n')) + (line > 1 ? 1 : 0);
const words = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]{3,}/g) || [];

/** The leading comment, or the first meaningful lines — a file's own summary. */
function fileSummary(text, path) {
  const block = /^\s*(?:\/\*\*?([\s\S]*?)\*\/|((?:\s*(?:\/\/|#)[^\n]*\n?)+)|"""([\s\S]*?)""")/.exec(text);
  const raw = block ? (block[1] || block[2] || block[3] || '') : '';
  const cleanLines = (raw || '').split('\n').map(l => l.replace(/^\s*(\*|\/\/|#)\s?/, '').trim()).filter(Boolean);
  if (cleanLines.length) return cleanLines.join(' ').slice(0, 240);
  if (MD.test(path)) {
    const para = text.split(/\n\s*\n/).map(p => p.trim()).find(p => p && !p.startsWith('#'));
    if (para) return para.replace(/\s+/g, ' ').slice(0, 240);
  }
  return text.split('\n').map(l => l.trim()).filter(l => l && !/^(import|from|use|export \*|['"]use)/.test(l)).slice(0, 2).join(' ').slice(0, 200);
}

function parseMd(text) {
  const symbols = [];
  for (const m of text.matchAll(/^(#{1,3})\s+(.+)$/gm)) symbols.push({ name: m[2].trim(), line: lineOf(text, m.index) });
  return symbols;
}

export const fileId = (mapId, path) => `${mapId}:file:${path}`;
export const dirId = (mapId, path) => `${mapId}:dir:${path}`;
export const rootIdOf = (mapId) => `${mapId}:project:`;
export const symbolId = (mapId, path, qualified) => `${mapId}:sym:${path}#${qualified}`;
export const exportId = (mapId, path, name) => `${mapId}:export:${path}#${name}`;
export const isCodePath = (path) => languageOf(path) !== 'unknown';
const pkgId = (mapId, pkg) => `${mapId}:package:${pkg}`;
const SELF_RECEIVERS = new Set(['this', 'self', 'Self']);

/**
 * ONE FILE → its nodes and edges, all owned by `path`. `index` is the code
 * index for the file (indexCode); omitted, the JS port runs synchronously.
 * Symbol ids carry the qualified name, not the line: an edit above a
 * function doesn't change its id, so relations to it stay valid.
 */
export function fileGraph({ mapId, path, text, fileSet, index = null }) {
  const owner = path;
  const nodes = [];
  const edges = [];
  const edgeKeys = new Set();
  const edge = (source, relation, target, extra = {}) => {
    const key = `${source}|${relation}|${target}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ source, relation, target, ...extra });
  };
  const fid = fileId(mapId, path);
  const lines = text.split('\n').length;
  const sourceHash = sha256(text);
  const byteLength = utf8Length(text);
  const language = languageOf(path);
  const ix = language !== 'unknown' ? (index || indexCodeJs(path, text)) : null;
  const provenance = ix ? `parsed:${ix.engine === 'native' ? 'native' : 'index'}` : 'parsed:pattern';
  const termsUsed = new Map();
  const useTerm = (name) => { if (!termsUsed.has(termKey(name))) termsUsed.set(termKey(name), termNode(name)); return termId(name); };

  const parent = path.includes('/') ? dirId(mapId, path.split('/').slice(0, -1).join('/')) : rootIdOf(mapId);
  edge(parent, 'contains', fid, { provenance: 'inventory' });

  // ── Markdown / other text: sections by pattern ──────────────────────────
  if (!ix) {
    const sections = MD.test(path) ? parseMd(text) : [];
    nodes.push({
      id: fid, type: 'file', title: path, owner, summary: fileSummary(text, path),
      keywords: [...new Set([...words(path), ...sections.flatMap(x => words(x.name))])].slice(0, 40).join(' '),
      contentRef: path, lineFrom: 1, lineTo: lines, provenance: sections.length ? 'parsed:pattern' : 'inventory',
      meta: { lines, bytes: text.length, byteLength, sourceHash, indexStatus: 'current' },
    });
    const seen = new Map();
    sections.forEach((sec, i) => {
      const n = (seen.get(sec.name) || 0) + 1;
      seen.set(sec.name, n);
      const to = sections[i + 1] ? Math.max(sec.line, sections[i + 1].line - 1) : lines;
      const id = symbolId(mapId, path, `${sec.name}${n > 1 ? `~${n}` : ''}`);
      nodes.push({
        id, type: 'section', title: sec.name, owner, summary: `section in ${path}, lines ${sec.line}-${to}`,
        keywords: words(sec.name).join(' '), contentRef: path, lineFrom: sec.line, lineTo: to, provenance: 'parsed:pattern',
        meta: { sourceHash, fromByte: lineByte(text, sec.line), toByte: lineByte(text, to + 1), indexStatus: 'current' },
      });
      edge(fid, 'contains', id, { provenance: 'parsed:pattern' });
      proseTerms(sec.name, { keywords: 0 }).forEach(pt => edge(id, 'mentions', useTerm(pt.name), { confidence: pt.confidence, provenance: 'parsed:pattern' }));
    });
    if (MD.test(path)) proseTerms(text).forEach(pt => edge(fid, 'mentions', useTerm(pt.name), { confidence: pt.confidence, provenance: 'parsed:pattern' }));
    return { nodes: [...nodes, ...termsUsed.values()], edges, symbols: sections.length };
  }

  // ── Code ────────────────────────────────────────────────────────────────
  const syms = ix.symbols;
  const seen = new Map();
  const symIds = syms.map((sym) => {
    const n = (seen.get(sym.qualified) || 0) + 1;
    seen.set(sym.qualified, n);
    return symbolId(mapId, path, `${sym.qualified}${n > 1 ? `~${n}` : ''}`);
  });
  nodes.push({
    id: fid, type: 'file', title: path, owner, summary: fileSummary(text, path),
    keywords: [...new Set([...words(path), ...syms.flatMap(sm => words(sm.name))])].slice(0, 40).join(' '),
    contentRef: path, lineFrom: 1, lineTo: lines, provenance,
    meta: {
      lines, bytes: text.length, byteLength, sourceHash, indexStatus: 'current', language,
      engine: ix.engine || 'js', contract: ix.contract, truncated: !!ix.truncated,
    },
  });
  syms.forEach((sym, i) => {
    const summary = [`${sym.kind} in ${path}, lines ${sym.line}-${sym.endLine}`, sym.signature, sym.doc && `— ${sym.doc}`].filter(Boolean).join(' · ');
    nodes.push({
      id: symIds[i], type: sym.kind, title: sym.name, owner, summary: summary.slice(0, 600),
      keywords: [...new Set([...words(sym.qualified), ...words(sym.doc).slice(0, 12)])].join(' '),
      contentRef: path, lineFrom: sym.line, lineTo: sym.endLine, provenance,
      meta: {
        sourceHash, fromByte: sym.fromByte, toByte: sym.toByte, qualified: sym.qualified, signature: sym.signature,
        doc: sym.doc || null, exported: !!sym.exported, indexStatus: 'current',
      },
    });
    edge(sym.parent >= 0 ? symIds[sym.parent] : fid, 'contains', symIds[i], { provenance });
    if (isName(sym.name)) edge(symIds[i], 'defines', useTerm(sym.name), { provenance });
  });

  // Names bound in this file → where they come from.
  const bindings = new Map();   // local → { file, name } | { ns: file } | { pkg }
  for (const im of ix.imports) {
    for (const r of resolveImport(path, language, im, fileSet)) {
      if (r.file) {
        if (r.file !== path) edge(fid, 'imports', fileId(mapId, r.file), { provenance });
        if (r.imported && r.imported !== '*') edge(fid, 'imports_name', exportId(mapId, r.file, r.imported), { provenance });
        if (r.local && r.local !== '*') bindings.set(r.local, r.imported === '*' ? { ns: r.file } : { file: r.file, name: r.imported });
      } else if (r.pkg) {
        nodes.push({ id: pkgId(mapId, r.pkg), type: 'package', title: r.pkg, summary: 'external dependency', keywords: words(r.pkg).join(' '), provenance, owner: null });
        edge(fid, 'uses', pkgId(mapId, r.pkg), { provenance });
        if (r.local && r.local !== '*') bindings.set(r.local, { pkg: r.pkg });
      }
    }
  }

  // Exports: one node per exported name, aliasing what it exports.
  const topByName = new Map();
  syms.forEach((sym, i) => { if (sym.parent < 0 && !topByName.has(sym.name)) topByName.set(sym.name, i); });
  const exported = new Set();
  for (const ex of ix.exports) {
    if (exported.has(ex.name)) continue;
    exported.add(ex.name);
    const eid = exportId(mapId, path, ex.name);
    const label = ex.name === 'default' ? `default (${ex.local || 'expression'})` : ex.name;
    nodes.push({ id: eid, type: 'export', title: label, owner, summary: `exported by ${path}${ex.source ? ` from ${ex.source}` : ''}`, keywords: words(ex.name).join(' '), contentRef: path, lineFrom: ex.line || null, lineTo: ex.line || null, provenance });
    edge(fid, 'exports', eid, { provenance });
    if (ex.source != null) {
      const [r] = resolveImport(path, language, { source: ex.source, kind: 'reexport', names: [{ imported: ex.local, local: ex.name }] }, fileSet);
      if (r?.file) edge(eid, 'aliases', exportId(mapId, r.file, r.imported === '*' && ex.local !== '*' ? ex.local : (r.imported || ex.local)), { provenance });
    } else if (ex.local && topByName.has(ex.local)) {
      edge(eid, 'aliases', symIds[topByName.get(ex.local)], { provenance });
    } else if (ex.local && bindings.get(ex.local)?.file) {
      const b = bindings.get(ex.local);
      edge(eid, 'aliases', exportId(mapId, b.file, b.name), { provenance });
    }
  }

  // Calls and references, resolved where the file says where a name comes from.
  const classOf = (i) => { let k = i; while (k >= 0 && syms[k].kind !== 'class') k = syms[k].parent; return k; };
  const sep = language === 'rust' ? '::' : '.';
  const byQualified = new Map();
  syms.forEach((sym, i) => { if (!byQualified.has(sym.qualified)) byQualified.set(sym.qualified, i); });
  const findLocal = (name, from) => {
    // Inner function of the caller, then a sibling, then a top-level name.
    if (from >= 0) {
      const own = syms.findIndex((s, k) => s.name === name && s.parent === from && k !== from);
      if (own >= 0) return own;
      const sib = syms.findIndex((s, k) => s.name === name && s.parent === syms[from].parent && k !== from && s.kind !== 'method');
      if (sib >= 0) return sib;
    }
    return topByName.has(name) && topByName.get(name) !== from ? topByName.get(name) : -1;
  };
  for (const c of ix.calls) {
    const from = c.symbol >= 0 ? symIds[c.symbol] : fid;
    let target = null;
    if (!c.receiver) {
      const local = findLocal(c.name, c.symbol);
      const b = bindings.get(c.name);
      if (local >= 0) target = symIds[local];
      else if (b?.file) target = exportId(mapId, b.file, b.name);
    } else if (SELF_RECEIVERS.has(c.receiver) && c.symbol >= 0) {
      const k = classOf(c.symbol);
      const hit = k >= 0 ? byQualified.get(`${syms[k].qualified}${sep}${c.name}`) : undefined;
      if (hit !== undefined) target = symIds[hit];
    } else {
      const b = bindings.get(c.receiver);
      const hit = byQualified.get(`${c.receiver}${sep}${c.name}`);
      if (b?.ns) target = exportId(mapId, b.ns, c.name);
      else if (hit !== undefined) target = symIds[hit];
    }
    if (target && target !== from) edge(from, c.kind === 'ref' ? 'references' : 'calls', target, { provenance: 'parsed:resolved' });
    if (c.kind !== 'ref' && isName(c.name)) {
      const self = c.symbol >= 0 && syms[c.symbol].name === c.name;
      if (!self) edge(from, 'calls', useTerm(c.name), { provenance });
    }
  }

  return { nodes: [...nodes, ...termsUsed.values()], edges, symbols: syms.length };
}

/** Project root, directories, and manifest scripts — owned by '__skeleton'. */
export function projectSkeleton({ mapId, name, paths, manifest }) {
  const owner = '__skeleton';
  const rootId = rootIdOf(mapId);
  const title = manifest?.name || name || 'Project';
  const nodes = [{ id: rootId, type: 'project', title, keywords: words(title).join(' '), provenance: 'inventory', owner }];
  const edges = [];
  const dirs = new Set();
  paths.forEach((p) => { const parts = p.split('/'); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/')); });
  for (const d of [...dirs].sort()) {
    nodes.push({ id: dirId(mapId, d), type: 'directory', title: `${d}/`, keywords: words(d).join(' '), provenance: 'inventory', owner });
    const parent = d.includes('/') ? dirId(mapId, d.split('/').slice(0, -1).join('/')) : rootId;
    edges.push({ source: parent, relation: 'contains', target: dirId(mapId, d), provenance: 'inventory' });
  }
  for (const [k, cmd] of Object.entries(manifest?.scripts || {})) {
    const sid = `${mapId}:script:${k}`;
    nodes.push({ id: sid, type: 'script', title: `npm run ${k}`, summary: String(cmd).slice(0, 200), keywords: words(k).join(' '), contentRef: manifest.path, provenance: 'manifest', owner });
    edges.push({ source: rootId, relation: 'contains', target: sid, provenance: 'manifest' });
  }
  return { nodes, edges, title };
}

export const PROJECT_LIMITATIONS = [
  'Code is indexed by a lexer-based parser (Rust core, or its JS port): exact ranges, imports, exports and calls, but no type checking.',
  'Calls are resolved through imports, exports and same-file definitions; anything else is linked BY NAME to a shared term, which may match several definitions.',
  'Dynamic imports, computed member calls (obj[x]()), macros\' expansions and generated code are not followed.',
];

/**
 * The whole project = skeleton + fileGraph(every file). Rows carry owners, so
 * the result can be saved at once or file by file with the same outcome.
 * `indexes`: Map path → code index (from indexProjectFiles); missing ones are
 * computed with the JS port. → { map, nodes, edges }
 */
export function buildProjectMap({ mapId, workspaceId, projectId = null, name, files, skipped = [], indexes = null }) {
  let manifest = null;
  for (const f of files) {
    if (/(^|\/)package\.json$/.test(f.path) && !manifest) {
      try { manifest = { path: f.path, ...JSON.parse(f.text) }; } catch { /* not JSON */ }
    }
  }
  const fileSet = new Set(files.map(f => f.path));
  const skel = projectSkeleton({ mapId, name, paths: files.map(f => f.path), manifest });
  const nodes = [...skel.nodes];
  const edges = skel.edges.map(e => ({ ...e, owner: '__skeleton' }));
  const packages = new Set();
  let symbols = 0;
  let native = 0;
  for (const f of files) {
    const index = indexes?.get(f.path) || null;
    if (index?.engine === 'native') native += 1;
    const g = fileGraph({ mapId, path: f.path, text: f.text, fileSet, index });
    symbols += g.symbols;
    g.nodes.forEach((n) => { if (n.type === 'package') packages.add(n.id); nodes.push(n); });
    g.edges.forEach(e => edges.push({ ...e, owner: f.path }));
  }
  const summary = [manifest?.description, `${files.length} files, ${symbols} symbols, ${packages.size} packages`].filter(Boolean).join(' · ');
  nodes[0] = { ...nodes[0], summary };
  return {
    map: {
      id: mapId, kind: 'project', title: skel.title, scopeId: workspaceId, rootId: rootIdOf(mapId), summary,
      meta: {
        projectId, workspaceId, indexContract: 2,
        files: files.length, symbols, packages: packages.size, skipped: skipped.length, nativeIndexed: native,
        skippedExamples: skipped.slice(0, 10),
        limitations: [
          ...PROJECT_LIMITATIONS,
          ...(skipped.length ? [`${skipped.length} files skipped (binary, too large, or build output).`] : []),
        ],
      },
    },
    nodes,
    edges,
  };
}

/** Code indexes for many files — the native core when linked (off the JS thread). */
export async function indexProjectFiles(files, { onProgress, signal } = {}) {
  const out = new Map();
  const code = files.filter(f => isCodePath(f.path));
  for (let i = 0; i < code.length; i++) {
    if (signal?.aborted) break;
    out.set(code[i].path, await indexCode(code[i].path, code[i].text));
    if (i % 25 === 0) onProgress?.(i / Math.max(1, code.length));
  }
  return out;
}
