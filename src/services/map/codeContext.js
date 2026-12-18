/**
 * Code context — what an edit needs, and nothing else.
 *
 *   codeContext({ symbolId, readText, maxChars })
 *
 * For one symbol: its exact source (numbered, bounded), the class or
 * function it sits in, the signatures of everything it calls or references
 * (resolved through import bindings and export nodes to the real
 * definitions), names it calls that could only be matched by name, and who
 * depends on it — the callers an edit can break. One tool result instead of
 * a dozen read_file/map_open rounds, and instead of the whole investigation.
 *
 *   impactOf({ mapId, path, ranges })   symbols touched by edited line ranges
 *                                       and their callers in OTHER files
 */
import { edgesFrom, edgesInto, nodesById, getNode, symbolsOfFile } from '../../db/maps';
import { numbered } from '../edit/textEdits';

const SYMBOL_TYPES = new Set(['function', 'method', 'class', 'type', 'variable', 'module', 'macro']);
export const isSymbolNode = (n) => !!n && SYMBOL_TYPES.has(n.type);

const loc = (n) => `${n.contentRef}:${n.lineFrom}${n.lineTo && n.lineTo !== n.lineFrom ? `-${n.lineTo}` : ''}`;
const sig = (n) => n.meta?.signature || n.title;
const line = (n) => `${n.type} ${n.meta?.qualified || n.title} — ${loc(n)} · ${sig(n)} [${n.id}]`;

/** export:<path>#<name> → { mapId, path, name } */
function parseExportId(id) {
  const m = /^(.*):export:(.*)#([^#]*)$/.exec(id || '');
  return m ? { mapId: m[1], path: m[2], name: m[3] } : null;
}

/**
 * Follow export aliases (and `export *` re-exports) to the defining symbol.
 * → { node, via: [ids] } | { node: null, reason }
 */
export async function resolveToSymbol(id, depth = 0, via = []) {
  if (depth > 5) return { node: null, reason: 'alias chain too long', via };
  const n = await getNode(id);
  if (isSymbolNode(n)) return { node: n, via };
  if (n && n.type === 'export') {
    const out = await edgesFrom([id], ['aliases']);
    if (!out.length) return { node: null, reason: `${n.title} is exported by ${n.contentRef} but not defined there (an expression)`, via: [...via, id] };
    return resolveToSymbol(out[0].target, depth + 1, [...via, id]);
  }
  const ex = parseExportId(id);
  if (!ex) return { node: null, reason: 'not a code symbol', via };
  // Not exported by that name: maybe through `export * from`.
  const star = await edgesFrom([`${ex.mapId}:export:${ex.path}#*`], ['aliases']);
  for (const e of star) {
    const target = parseExportId(e.target);
    if (!target) continue;
    const r = await resolveToSymbol(`${ex.mapId}:export:${target.path}#${ex.name}`, depth + 1, [...via, id]);
    if (r.node) return r;
  }
  const file = await getNode(`${ex.mapId}:file:${ex.path}`);
  return { node: null, reason: file ? `${ex.path} has no export "${ex.name}" (renamed or removed?)` : `${ex.path} is not in the project map`, via };
}

/**
 * Every id that stands for this symbol: its export nodes, names re-exported
 * from them, and the virtual `export:<barrel>#<name>` ids of files that
 * re-export the module with `export *` (importers point at those).
 */
async function aliasesOf(symbolId) {
  const ids = [symbolId];
  let frontier = [symbolId];
  for (let d = 0; d < 4 && frontier.length; d++) {
    const inc = (await edgesInto(frontier, ['aliases'])).map(e => e.source);
    // `export * from './client'` in index.js: export:index.js#* aliases export:client.js#*
    const stars = [];
    for (const id of frontier) {
      const ex = parseExportId(id);
      if (!ex || ex.name === '*') continue;
      const barrels = await edgesInto([`${ex.mapId}:export:${ex.path}#*`], ['aliases']);
      barrels.forEach((b) => { const bx = parseExportId(b.source); if (bx) stars.push(`${bx.mapId}:export:${bx.path}#${ex.name}`); });
    }
    frontier = [...inc, ...stars].filter(x => !ids.includes(x));
    ids.push(...frontier);
  }
  return ids;
}

/** Who calls / references / imports this symbol (any file). */
export async function callersOf(symbolId, { limit = 40 } = {}) {
  const ids = await aliasesOf(symbolId);
  const inc = (await edgesInto(ids, ['calls', 'references', 'imports_name'])).filter(e => !ids.includes(e.source));
  const nodes = await nodesById(inc.map(e => e.source));
  const seen = new Set();
  const out = [];
  for (const e of inc) {
    const n = nodes.get(e.source);
    if (!n || seen.has(n.id)) continue;
    // A file that imports the name AND has a symbol calling it: the symbol says more.
    seen.add(n.id);
    out.push({ node: n, relation: e.relation });
    if (out.length >= limit) break;
  }
  const callerFiles = new Set(out.filter(x => x.node.type !== 'file').map(x => x.node.contentRef));
  return out.filter(x => x.node.type !== 'file' || x.relation !== 'imports_name' || !callerFiles.has(x.node.contentRef));
}

async function descendants(id, max = 60) {
  const all = [id];
  let frontier = [id];
  while (frontier.length && all.length < max) {
    const out = await edgesFrom(frontier, ['contains']);
    frontier = out.map(e => e.target).filter(x => !all.includes(x));
    all.push(...frontier);
  }
  return all;
}

/**
 * The context for one symbol, as text. `readText(path)` → current file text
 * (the caller checks freshness first). → { content, trail, node }
 */
export async function codeContext({ symbolId, readText, maxChars = 7000, maxLines = 160 }) {
  const node = await getNode(symbolId);
  if (!isSymbolNode(node)) return { content: `No code symbol ${symbolId}. Find one with map_find (type function/class/method) or map_symbol.`, node: null };
  const parts = [];
  parts.push(`${line(node)}${node.meta?.exported ? ' · exported' : ''}`);
  if (node.meta?.doc) parts.push(`doc: ${node.meta.doc}`);

  // Where it sits: the enclosing class/function.
  const up = await edgesInto([symbolId], ['contains']);
  const parent = up.length ? await getNode(up[0].source) : null;
  if (isSymbolNode(parent)) parts.push(`inside: ${parent.type} ${parent.meta?.qualified || parent.title} · ${sig(parent)} [${parent.id}]`);

  // The source itself.
  const text = await readText(node.contentRef);
  if (text != null) {
    const total = node.lineTo - node.lineFrom + 1;
    if (total <= maxLines) {
      parts.push(`── source ──\n${numbered(text, { from: node.lineFrom, to: node.lineTo, maxChars: Math.floor(maxChars * 0.6) }).text}`);
    } else {
      const head = numbered(text, { from: node.lineFrom, to: node.lineFrom + Math.floor(maxLines * 0.7), maxChars: Math.floor(maxChars * 0.45) }).text;
      const tail = numbered(text, { from: node.lineTo - Math.floor(maxLines * 0.15), to: node.lineTo, maxChars: Math.floor(maxChars * 0.12) }).text;
      parts.push(`── source (${total} lines; middle omitted — read_file for it) ──\n${head}\n…\n${tail}`);
    }
  }

  // Members of a class / inner functions: signatures only.
  const kids = (await edgesFrom([symbolId], ['contains'])).map(e => e.target);
  if (kids.length) {
    const km = await nodesById(kids);
    parts.push(`── contains ──\n${kids.map(k => km.get(k)).filter(Boolean).slice(0, 30).map(line).join('\n')}`);
  }

  // What it depends on (its own body and nested functions).
  const scope = await descendants(symbolId);
  const out = await edgesFrom(scope, ['calls', 'references']);
  const resolvedNames = new Set();
  const deps = [];
  const unresolved = [];
  const seen = new Set(scope);
  for (const e of out) {
    if (e.target.startsWith('term:') || seen.has(e.target)) continue;
    seen.add(e.target);
    const r = await resolveToSymbol(e.target);
    if (r.node) {
      if (seen.has(r.node.id) && r.via.length) continue;
      seen.add(r.node.id);
      resolvedNames.add(r.node.title);
      deps.push(`${e.relation} ${line(r.node)}`);
    } else {
      const ex = parseExportId(e.target);
      unresolved.push(`${ex ? ex.name : e.target}: ${r.reason}`);
    }
  }
  const byName = [...new Set(out.filter(e => e.target.startsWith('term:')).map(e => e.target.slice(5)))]
    .filter(t => ![...resolvedNames].some(n => n.toLowerCase().replace(/[_-]/g, '') === t));
  if (deps.length) parts.push(`── depends on ──\n${deps.slice(0, 30).join('\n')}${deps.length > 30 ? `\n(+${deps.length - 30} more)` : ''}`);
  if (unresolved.length) parts.push(`── unresolved imports ──\n${unresolved.slice(0, 10).join('\n')}`);
  if (byName.length) parts.push(`by name only (external, built-in, or not resolvable statically): ${byName.slice(0, 25).join(', ')}`);

  // Who depends on it.
  const callers = await callersOf(symbolId);
  if (callers.length) parts.push(`── used by (${callers.length}) ──\n${callers.slice(0, 20).map(c => `${c.relation === 'imports_name' ? 'imported by' : c.relation === 'references' ? 'referenced in' : 'called in'} ${c.node.type === 'file' ? `file ${c.node.title}` : line(c.node)}`).join('\n')}`);
  else parts.push(node.meta?.exported ? 'used by: nothing in this project imports it (may be an entry point or public API)' : 'used by: no callers found in the map');

  let content = parts.join('\n');
  if (content.length > maxChars) content = `${content.slice(0, maxChars)}\n[… cut at ${maxChars} characters]`;
  return {
    content,
    node,
    trail: {
      from: `${node.type} ${node.title}`,
      steps: [
        ...deps.slice(0, 6).map(d => ({ dir: '→', relation: d.split(' ')[0], title: d.split(' — ')[0].split(' ').slice(1).join(' ') })),
        ...callers.slice(0, 6).map(c => ({ dir: '←', relation: c.relation, title: `${c.node.type} ${c.node.title}`, id: c.node.id })),
      ],
    },
  };
}

/**
 * Edited line ranges (in the NEW text) → the symbols they touch and who
 * depends on those symbols from other files. Read before re-mapping.
 */
export async function impactOf({ mapId, path, ranges }) {
  const syms = await symbolsOfFile(mapId, path);
  const touched = syms.filter(s => ranges.some(r => s.lineFrom <= r.to && r.from <= s.lineTo))
    // Innermost only: a method edit is not reported as an edit of its whole class.
    .filter((s, _, all) => !all.some(o => o !== s && o.lineFrom >= s.lineFrom && o.lineTo <= s.lineTo && (o.lineFrom > s.lineFrom || o.lineTo < s.lineTo)));
  const out = [];
  for (const s of touched.slice(0, 6)) {
    const callers = (await callersOf(s.id, { limit: 12 })).filter(c => c.node.contentRef !== path);
    out.push({ symbol: s, callers });
  }
  return out;
}
