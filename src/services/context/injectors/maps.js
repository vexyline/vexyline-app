import { t as tx } from '../../../i18n';
/**
 * Navigating maps — progressive disclosure, per docs/plans/mapped-context.md:
 *
 *   map_overview   which maps exist here; one map's summary, counts, top level
 *   map_find       nodes by name or topic
 *   map_open       one node: what it contains, what it relates to, its path
 *   read_file      exact lines of a project file (numbered)
 *   edit_file      change lines of a project file (services/edit/textEdits):
 *                  returns only the changed hunks, never the whole file
 *   undo_file_edit revert the last edit to a file
 *
 * ECONOMY: every result is a few terse lines per node ("type title — summary
 * [id]"), capped. Nothing is read in full unless asked, by line range.
 */
import { writeTracked, newChangeSet, revisionOf, changesSince } from '../../workspace/journal';
import { writeResult } from '../../workspace/toolText';
import { overview, find, open, pathTo } from '../../../db/maps';
import { mapsFor, syncNotebook, syncConversation, updateProjectFile } from '../../map';
import { readFile, writeFile } from '../../workspace/storage';
import { applyEdits, revertEdits, numbered, unifiedDiff } from '../../edit/textEdits';
import { listMaps, neighbors, shortestPath, termUsage } from '../../../db/maps';
import { termId } from '../../map/terms';
import { fileShapes, describeShape } from '../../map/shape';
import { appGetState } from '../../appState';
import { canAccess } from '../../../features/notebook/access';
import { health as nativeCoreHealth } from '../../core/native';
import { sha256 } from '../../security/sha256';
import { bindProjectWorkspace, recordProjectAction, recordSourceRead } from '../projectContinuation';
import { getContinuationSource, listContinuationSources } from '../../../db/continuation';
import { codeContext, impactOf, isSymbolNode } from '../../map/codeContext';
import { ensureProjectMap, isCurrentProjectMap } from '../../map';
import { workspaces } from '../../workflows/engine';
import { symbolsNamed, getNode } from '../../../db/maps';
import { grepWorkspace, grepText, globToRegex } from '../../workspace/grep';
import { addProjectNote } from '../../coding/session';
import { listFiles } from '../../workspace/storage';

const MAX_LINES_OUT = 40;
/**
 * Notebook nodes of entries this assistant may not see are left out of every
 * map result (the same rule as the Notebook tools).
 */
const hiddenFor = (ctx) => {
  const all = appGetState().notebook?.artifacts || [];
  const hide = new Set(all.filter(a => !canAccess(a, { assistantId: ctx.assistant?.id, roomId: ctx.roomId })).map(a => a.id));
  return (n) => {
    if (!n?.id?.startsWith('map_notebook:artifact:')) return false;
    return hide.has(n.id.slice('map_notebook:artifact:'.length).split('#')[0]);
  };
};

const row = (n) => `${n.type} ${n.title}${n.lineFrom && n.type !== 'file' ? ` (lines ${n.lineFrom}-${n.lineTo})` : ''}${n.summary ? ` — ${String(n.summary).slice(0, 120)}` : ''} [${n.id}]`;

/** Per workspace: the last edits, for undo_file_edit (kept in the workspace). */
async function loadRevisions(ws) { try { return JSON.parse(await readFile(ws, '.vexyline/revisions.json') || '[]'); } catch { return []; } }
function saveRevisions(ws, list) { writeFile(ws, '.vexyline/revisions.json', JSON.stringify(list.slice(-50))); }

async function resolveFile(args, ctx) {
  const activeWorkspace = args.workspace_id || ctx.continuation?.workspaceId;
  let maps = await listMaps({ kind: 'project' });
  let m = args.map
    ? maps.find(x => x.id === args.map || x.title === args.map || x.scopeId === args.map)
    : activeWorkspace ? maps.find(x => x.scopeId === activeWorkspace) : maps[0];
  // A workspace without a map (created by an assistant, or imported before
  // the code index): map it now instead of refusing.
  const wsId = !m || !isCurrentProjectMap(m) ? (m?.scopeId || activeWorkspace || (args.map && workspaces().find(w => w.id === args.map || w.name === args.map)?.id)) : null;
  if (wsId) {
    const ws = workspaces().find(w => w.id === wsId) || { id: wsId };
    m = await ensureProjectMap(ws).catch(() => null) || m;
    maps = await listMaps({ kind: 'project' });
  }
  if (!m) {
    const list = workspaces();
    return { error: list.length
      ? `Which workspace? Pass map (a workspace id): ${list.slice(0, 8).map(w => `${w.name} (${w.id})`).join(', ')}.`
      : 'There is no workspace yet: create one with create_workspace, or import a .zip from the Library (Import & export).' };
  }
  if (ctx.isContinue && activeWorkspace && m.scopeId !== activeWorkspace) {
    return { error: `Continue is scoped to workspace ${activeWorkspace}; this map belongs to ${m.scopeId}.` };
  }
  const recentSources = ctx.continuation?.id
    ? await listContinuationSources(ctx.continuation.id, { limit: 20 }) : null;
  const recentFile = recentSources?.sources.find(f => f.sourceKind === 'file' && f.workspaceId === m.scopeId);
  const path = String(args.path || (ctx.isContinue ? recentFile?.path : '') || '').replace(/^\/+/, '');
  if (!path) return { error: 'Give the file path (as shown in the map).' };
  return { map: m, path };
}

async function freshness(map, path, text, actual = sha256(text)) {
  const entry = await open(`${map.id}:file:${path}`).catch(() => null);
  const expected = entry?.node?.meta?.sourceHash;
  if (!expected) return null;
  return actual === expected ? null : `The index for ${path} is stale. Source changed outside the index (indexed ${expected.slice(0, 12)}, current ${actual.slice(0, 12)}). Refresh the project map before reading or editing this location.`;
}

export default {
  id: 'maps',
  applies: () => true,
  system: (ctx) => (ctx.toolsOffered
    ? (ctx.projectInstructions ? `PROJECT INSTRUCTIONS (${ctx.projectInstructions.file} in the workspace — follow them; project_note adds to them):\n${ctx.projectInstructions.text}\n\n` : '')
      + (ctx.workingSet ? 'WORKING SET: files you read stay in view, CURRENT (your edits included), at the end of these instructions — never read those lines again. For a broad question about the code ("how does X work", "where is Y handled across the project") call explore(question): a helper searches in its own context and returns the answer with the exact places. ' : '')
      + 'CODING, cheapest first: (1) grep(pattern) finds where things are, with the lines around them; (2) read_file only the range you need; (3) edit_file by line numbers / old text — never rewrite a whole file for a change. For BIG projects or dependency questions (who calls this, what breaks if it changes, how two parts connect) use the maps: code_context on a function before changing it (its source, what it uses across files, its callers), map_symbol / map_related / map_path to trace. Projects, the Library and this conversation are maps connected through shared names (map_overview → map_find / map_open). Never read or rewrite a whole file when lines will do.'
    : null),
  tools: (ctx) => {
    // EVERY map tool first brings the Notebook map (and this conversation's)
    // up to date — once per reply; only changed entries are rebuilt. It was
    // synced only by map_overview without arguments, so map_find / related /
    // path searched a map from whenever it was last built ("no nodes found").
    const fresh = async () => {
      if (ctx.mapsFresh) return;
      ctx.mapsFresh = true;
      await syncNotebook().catch(() => {});
      if (ctx.roomId) await syncConversation(ctx.roomId).catch(() => {});
    };
    return [
    {
      name: 'list_inspected_sources',
      brief: 'List saved reading positions for this project.',
      description: 'Page through all source cursors in the active task without loading whole files.',
      parameters: { type: 'object', properties: {
        from: { type: 'integer' }, limit: { type: 'integer' },
      } },
      activity: () => tx('steps.listingInspectedSources', 'Listing inspected sources'),
      async run(args) {
        if (!ctx.continuation?.id) return 'No active saved task in this conversation.';
        const page = await listContinuationSources(ctx.continuation.id, { from: args.from, limit: args.limit });
        return `${page.total} inspected sources.\n${page.sources.map(s => `${s.sourceKind} ${s.sourceId}: next line ${s.nextLine}${s.nextChar ? ` character ${s.nextChar}` : ''} of ${s.totalLines}`).join('\n') || '(none)'}${page.next != null ? `\n[next: from=${page.next}]` : ''}`;
      },
    },
    {
      name: 'map_index_status',
      brief: 'Inspect code index freshness and native core availability.',
      description: 'Report the bounded code-index/native-core status without loading the graph. Native indexing is optional until the platform bridge is built.',
      parameters: { type: 'object', properties: { map: { type: 'string' } } },
      activity: () => tx('steps.checkingCodeIndexStatus', 'Checking code index status'),
      async run(args) {
        const core = nativeCoreHealth();
        const maps = await listMaps({ kind: 'project' });
        const selected = args.map ? maps.find(m => m.id === args.map || m.title === args.map) : maps[0];
        const fresh0 = selected?.scopeId ? await changesSince(selected.scopeId, selected.updatedAt).catch(() => null) : null;
        const freshness = !selected ? '' : !fresh0 ? '\nfreshness: unknown'
          : fresh0.changes ? `\nfreshness: STALE — ${fresh0.changes} change(s) to ${fresh0.files} file(s) since the map was built (newest ${fresh0.newest}); line numbers and symbols from the map may be off — read_file before editing, or ask the user to Update maps now`
            : '\nfreshness: current (no file changes since the map was built)';
        return `native_core: ${core?.available === false ? 'unavailable (JS fallback active)' : JSON.stringify(core)}\nproject_map: ${selected ? `${selected.title} [${selected.id}] workspace_id=${selected.scopeId || '—'} updated ${selected.updatedAt}` : 'none'}${freshness}`;
      },
    },
    {
      name: 'map_overview',
      brief: 'List the maps here, or show one map\'s summary and top level.',
      description: 'Without a map: the maps you can navigate (projects, the Library, this conversation). With map: its summary, node counts by type, limitations, and top-level nodes.',
      parameters: { type: 'object', properties: { map: { type: 'string', description: 'Map id (from the list)' } } },
      activity: () => tx('steps.lookingAtTheMap', 'Looking at the map'),
      async run(args) {
        await fresh();
        if (!args.map) {
          await syncNotebook().catch(() => {});
          if (ctx.roomId) await syncConversation(ctx.roomId).catch(() => {});
          const maps = await mapsFor(ctx.roomId);
          if (!maps.length) return 'No maps yet.';
          // Project maps say whether they are behind their workspace.
          const marks = await Promise.all(maps.map(m => (m.kind === 'project' && m.scopeId
            ? changesSince(m.scopeId, m.updatedAt).then(f => (f.changes ? ` · STALE (${f.changes} change(s) since)` : ''), () => '') : Promise.resolve(''))));
          return maps.map((m, i) => `${m.kind} "${m.title}" — ${m.summary || ''} [${m.id}]${marks[i]}`).join('\n');
        }
        const o = await overview(args.map);
        if (!o) return 'No such map.';
        const counts = Object.entries(o.counts).map(([k, v]) => `${v} ${k}`).join(', ');
        const lim = o.map.meta?.limitations?.length ? `\nLimits: ${o.map.meta.limitations.join(' ')}` : '';
        return `${o.map.title}: ${o.map.summary || ''}\n${counts}${lim}\nTop level:\n${o.top.map(row).join('\n')}`;
      },
    },
    {
      name: 'map_find',
      brief: 'Find nodes in a map by name or topic.',
      description: 'Search a map\'s nodes (titles, summaries, keywords). Optional type: file, function, class, section, script, package, artifact, question, answer.',
      parameters: {
        type: 'object',
        properties: {
          map: { type: 'string', description: 'Map id' },
          query: { type: 'string', description: 'Words to look for' },
          type: { type: 'string', description: 'Only this node type' },
        },
        required: ['map', 'query'],
      },
      activity: (a) => tx('steps.searchingTheMap', 'Searching the map: {{p1}}', { p1: String(a?.query || '').slice(0, 40) }),
      async run(args) {
        await fresh();
        const hidden = hiddenFor(ctx);
        const all = await find(args.map, args.query, { type: args.type || null, limit: 30 });
        const hits = all.filter(n => !hidden(n)).slice(0, 15);
        const hiddenCount = all.filter(hidden).length;
        // Say when matches exist but are hidden by access — "nothing matches"
        // looked like the Notebook had no such entries at all.
        const note = hiddenCount
          ? `\n(${hiddenCount} more match${hiddenCount === 1 ? 'es' : ''} in entries you are not allowed to see — they belong to other assistants or conversations. The user can share them: the entry's "Who can see this", or a folder shared with you.)`
          : '';
        return {
          content: hits.length ? hits.map(row).join('\n') + note : `Nothing in this map matches that you can see.${note}`,
          trail: { from: `search "${args.query}"`, visited: hits.map(h => ({ id: h.id, title: `${h.type} ${h.title}` })) },
        };
      },
    },
    {
      name: 'map_open',
      brief: 'Open a map node: what it contains and relates to.',
      description: 'One node by id: its summary, where it sits (path to the root), what it contains, and its relations in both directions (imports, uses, produced, answered_by, related_to…).',
      parameters: { type: 'object', properties: { node: { type: 'string', description: 'Node id' } }, required: ['node'] },
      activity: () => tx('steps.openingAMapNode', 'Opening a map node'),
      async run(args) {
        await fresh();
        const hidden = hiddenFor(ctx);
        const o = await open(args.node);
        if (!o || hidden(o.node)) return 'No such node.';
        o.children = o.children.filter(n => !hidden(n));
        o.outgoing = o.outgoing.filter(r => !hidden(r.node));
        o.incoming = o.incoming.filter(r => !hidden(r.node));
        const path = (await pathTo(args.node)).map(n => n.title).join(' › ');
        const rel = (list, dir) => list.slice(0, 20).map(r => `${dir} ${r.relation}: ${row(r.node)}`).join('\n');
        const trail = {
          from: `${o.node.type} ${o.node.title}`,
          steps: [
            ...o.children.slice(0, 10).map(n => ({ dir: '→', relation: 'contains', title: `${n.type} ${n.title}`, id: n.id })),
            ...o.outgoing.slice(0, 10).map(r => ({ dir: '→', relation: r.relation, title: `${r.node.type} ${r.node.title}`, id: r.node.id })),
            ...o.incoming.slice(0, 10).map(r => ({ dir: '←', relation: r.relation, title: `${r.node.type} ${r.node.title}`, id: r.node.id })),
          ],
        };
        const content = [
          row(o.node),
          path ? `in: ${path}` : '',
          o.node.provenance ? `(${o.node.provenance})` : '',
          o.children.length ? `contains:\n${o.children.slice(0, 30).map(row).join('\n')}` : '',
          o.outgoing.length ? rel(o.outgoing, '→') : '',
          o.incoming.length ? rel(o.incoming, '←') : '',
        ].filter(Boolean).join('\n');
        return { content, trail };
      },
    },
    {
      name: 'map_symbol',
      brief: 'Who defines, calls and mentions a name — across code, Library and conversations.',
      description: 'For a name (function, class, concept): where it is defined, what calls it, and which Library sections or conversation messages mention it — across every map. The fastest way to see how something is used and discussed.',
      parameters: { type: 'object', properties: { name: { type: 'string', description: 'The name, e.g. makeStore' } }, required: ['name'] },
      activity: (a) => tx('steps.tracing', 'Tracing {{p1}}', { p1: String(a?.name || '').slice(0, 40) }),
      async run(args) {
        await fresh();
        const by = await termUsage(termId(args.name));
        const hidden = hiddenFor(ctx);
        Object.keys(by).forEach((k) => { if (Array.isArray(by[k]) && k !== '__stated') by[k] = by[k].filter(n => !hidden(n)); });
        const part = (label, list) => (list?.length ? `${label}:\n${list.slice(0, 12).map(row).join('\n')}` : '');
        const stated = (by.__stated || []).slice(0, 20)
          .map(r => `${r.dir === '→' ? `${args.name} --${r.relation}--> ${r.node.title}` : `${r.node.title} --${r.relation}--> ${args.name}`}`);
        const out = [
          part('defined in', by.defines),
          part('called from', by.calls),
          stated.length ? `stated relations:\n${stated.join('\n')}` : '',
          part('stated in', by.states),
          part('mentioned in', by.mentions),
        ].filter(Boolean).join('\n');
        if (!out) return `Nothing in any map defines, calls or mentions "${args.name}".`;
        const trail = {
          from: `name ${args.name}`,
          steps: [
            ...(by.__stated || []).slice(0, 8).map(r => ({ dir: r.dir, relation: r.relation, title: r.node.title, id: r.node.id })),
            ...['defines', 'calls', 'states', 'mentions'].flatMap(rel => (by[rel] || []).slice(0, 6)
              .map(n => ({ dir: '←', relation: rel, title: `${n.type} ${n.title}`, id: n.id }))),
          ],
        };
        const content = by.calls?.length && !by.defines?.length ? `${out}\n(no definition found: it may be external or renamed)` : out;
        return { content, trail };
      },
    },
    {
      name: 'map_related',
      brief: 'What is connected to a node within a few steps, across maps.',
      description: 'Nodes connected to this one within `hops` (default 2), in any map — through imports, calls, shared names, mentions, what produced what. Optional relations to follow only some kinds (e.g. ["imports"], ["calls","defines"]).',
      parameters: {
        type: 'object',
        properties: {
          node: { type: 'string', description: 'Node id' },
          hops: { type: 'integer', description: '1–3 (default 2)' },
          relations: { type: 'array', items: { type: 'string' }, description: 'Only these relations' },
        },
        required: ['node'],
      },
      activity: () => tx('steps.followingRelations', 'Following relations'),
      async run(args) {
        await fresh();
        const hops = Math.max(1, Math.min(3, parseInt(args.hops, 10) || 2));
        const hidden = hiddenFor(ctx);
        const list = (await neighbors(args.node, { hops, relations: args.relations?.length ? args.relations : null, limit: 40 }))
          .filter(r => !hidden(r.node)).slice(0, 25);
        if (!list.length) return 'Nothing connected within that distance.';
        return {
          content: list.map(r => `${r.hops}· ${r.via.map(v => `${v.dir}${v.relation}`).join(' ')} ${row(r.node)}`).join('\n'),
          trail: {
            from: args.node,
            steps: list.slice(0, 12).map(r => ({ dir: '', relation: r.via.map(v => `${v.dir}${v.relation}`).join(' '), title: `${r.node.type} ${r.node.title}`, id: r.node.id })),
          },
        };
      },
    },
    {
      name: 'map_path',
      brief: 'How two nodes are connected (the chain of relations).',
      description: 'The shortest chain of relations between two nodes, in any maps — e.g. from a question in this conversation to the function it concerns.',
      parameters: {
        type: 'object',
        properties: { from: { type: 'string', description: 'Node id' }, to: { type: 'string', description: 'Node id' } },
        required: ['from', 'to'],
      },
      activity: () => tx('steps.tracingAConnection', 'Tracing a connection'),
      async run(args) {
        await fresh();
        const hidden = hiddenFor(ctx);
        const p = await shortestPath(args.from, args.to, { maxHops: 5 });
        if (!p || [p.start, ...p.steps.map(x => x.node)].some(hidden)) return 'No connection within 5 steps.';
        return {
          content: [row(p.start), ...p.steps.map(st => `  ${st.dir}${st.relation} ${row(st.node)}`)].join('\n'),
          trail: {
            from: `${p.start.type} ${p.start.title}`,
            steps: p.steps.map(st => ({ dir: st.dir, relation: st.relation, title: `${st.node?.type} ${st.node?.title}`, id: st.node?.id })),
          },
        };
      },
    },
    {
      name: 'code_context',
      brief: 'One function/class: its source, what it depends on (resolved), and who calls it.',
      description: 'The slice of code an edit needs: the symbol\'s exact source (numbered lines), the class or function it sits in, the signature and location of everything it calls or references (followed through imports and re-exports to the real definition), names that could only be matched by name, unresolved imports, and every caller in the project. Give node (a symbol id from the map) or name (+ path when the name is defined in several files).',
      parameters: {
        type: 'object',
        properties: {
          node: { type: 'string', description: 'Symbol node id' },
          name: { type: 'string', description: 'Function/class/method name, e.g. makeStore or Store.load' },
          path: { type: 'string', description: 'File that defines it, when the name is ambiguous' },
          map: { type: 'string', description: 'Project map id' },
        },
      },
      activity: (a) => tx('steps.collectingTheCodeAround', 'Collecting the code around {{p1}}', { p1: String(a?.name || a?.node || '').split(/[#:]/).pop().slice(0, 40) }),
      async run(args) {
        const maps = await listMaps({ kind: 'project' });
        const active = ctx.continuation?.workspaceId;
        const scoped = args.map ? maps.filter(m => m.id === args.map || m.title === args.map) : active ? maps.filter(m => m.scopeId === active) : maps;
        let id = args.node ? String(args.node) : null;
        if (!id && args.name) {
          const want = String(args.name);
          const hits = (await Promise.all(scoped.map(m => symbolsNamed(want, { mapId: m.id }))))
            .flat()
            .filter(n => !args.path || n.contentRef === String(args.path).replace(/^\/+/, ''))
            .filter(n => !/[.:]/.test(want) || [n.meta?.qualified].some(q => q && (q === want || q.endsWith(`.${want}`) || q.endsWith(`::${want}`))));
          if (!hits.length) return `No function, class or method named "${want}" in ${scoped.length ? 'the project map' : 'any project map'}. Try map_find or map_symbol.`;
          if (hits.length > 1) return `"${want}" is defined in ${hits.length} places — pass node:\n${hits.slice(0, 12).map(row).join('\n')}`;
          id = hits[0].id;
        }
        if (!id) return 'Give node (a symbol id) or name.';
        const node = await getNode(id);
        if (!isSymbolNode(node)) return `Not a code symbol: ${id}. code_context works on functions, methods, classes, types and variables.`;
        const map = maps.find(m => m.id === node.mapId);
        if (!map) return 'That symbol\'s project map is gone.';
        if (ctx.isContinue && active && map.scopeId !== active) return `Continue is scoped to workspace ${active}; this symbol belongs to ${map.scopeId}.`;
        // Always from the CURRENT file: a stale index is refreshed first.
        const text = await readFile(map.scopeId, node.contentRef);
        if (text == null) return `File ${node.contentRef} is no longer in the workspace.`;
        let symbolId = id;
        if (await freshness(map, node.contentRef, text)) {
          await updateProjectFile(map, node.contentRef, text).catch(() => {});
          const again = await getNode(id);
          if (!isSymbolNode(again)) return `${node.contentRef} changed and "${node.title}" is no longer defined there. Use map_find to locate it.`;
          symbolId = again.id;
        }
        const r = await codeContext({
          symbolId, maxChars: Math.min(ctx.readChars || 9000, 12000),
          readText: path => (path === node.contentRef ? Promise.resolve(text) : readFile(map.scopeId, path)),
        });
        if (r.node && ctx.continuation?.id) {
          ctx.continuation = await bindProjectWorkspace(ctx.continuation, { id: map.scopeId, projectId: map.meta?.projectId || null });
        }
        // A data literal (a list of items, a table of entries): its shape, so
        // new entries go in with the same structure.
        const shape = fileShapes(node.contentRef, text).find(x => x.name === node.title);
        return { content: shape ? `${r.content}\n\nDATA SHAPE: ${describeShape(shape)}` : r.content, trail: r.trail };
      },
    },
    {
      name: 'data_shape',
      brief: 'The structure of the data in a file: lists, their item keys, where to add.',
      description: 'For a JSON file or a JS/TS file with data literals (const ITEMS = [ … ], export default { … }): each list or table — how many items, the keys every item has (? = only some), the first and last item\'s line — so you ADD entries of the same shape with edit_file (insert after the last item) instead of rewriting the file. Default: the active workspace.',
      parameters: { type: 'object', properties: { path: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['path'] },
      activity: (a) => tx('steps.readingDataShape', 'Reading the shape of {{p1}}', { p1: a?.path || 'a file' }),
      async run(args) {
        const ws = args.workspace_id || ctx.continuation?.workspaceId;
        if (!ws) return 'No workspace: pass workspace_id (list_workspaces / open_app).';
        const path = String(args.path || '').replace(/^\.?\//, '');
        const text = await readFile(ws, path).catch(() => null);
        if (text == null) return `No file ${path} in workspace ${ws}.`;
        const shapes = fileShapes(path, text);
        return shapes.length ? `${path} · revision ${revisionOf(text)}\n${shapes.map(describeShape).join('\n')}` : `${path}: no list or table of data found (small objects are not listed).`;
      },
    },
    {
      name: 'glob',
      brief: 'List project files matching a pattern (sizes, no reading).',
      description: 'Files of a workspace whose path matches a glob ("src/**/*.ts", "*.{rs,toml}", "tests/") with their sizes and line counts — the project\'s shape without reading anything. Default: every file (first 300).',
      parameters: { type: 'object', properties: { pattern: { type: 'string' }, workspace_id: { type: 'string' } } },
      activity: (a) => tx('steps.globbing', 'Listing files {{p1}}', { p1: a?.pattern || '' }),
      async run(args) {
        const list = workspaces();
        const wsId = args.workspace_id ? (list.find(w => w.id === args.workspace_id || w.name === args.workspace_id)?.id || null)
          : ctx.continuation?.workspaceId || (list.length === 1 ? list[0].id : null);
        if (!wsId) return list.length ? `Which workspace? Pass workspace_id: ${list.slice(0, 8).map(w => `${w.name} (${w.id})`).join(', ')}.` : 'There is no workspace yet.';
        const re = globToRegex(args.pattern);
        const files = listFiles(wsId).filter(f => !f.path.startsWith('.vexyline/') && (!re || re.test(f.path))).sort((a, b) => a.path.localeCompare(b.path));
        if (!files.length) return `No file matches ${args.pattern || '*'}.`;
        const fmt = (n) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
        return `${files.length} file(s)${files.length > 300 ? ' — first 300' : ''} in workspace_id=${wsId}:\n${files.slice(0, 300).map(f => `${f.path}  ${fmt(f.size || 0)}`).join('\n')}`;
      },
    },
    {
      name: 'explore',
      brief: 'Ask a helper to search the code and answer (its own context).',
      description: 'A helper with read-only tools (grep, read, maps) answers a question about the project in ITS OWN context and returns the answer with exact places (path:lines). Use it for broad questions ("how is auth wired", "where are all the places that call X", "what does this project do") so the search does not fill yours. Then read only what you will change.',
      parameters: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] },
      activity: (a) => tx('steps.exploring', 'Exploring: {{p1}}', { p1: String(a?.question || '').slice(0, 60) }),
      async run(args, turn) {
        if (!turn?.explore) return 'Exploring is not available in this turn — use grep and read_file.';
        const wsHint = ctx.continuation?.workspaceId ? ` (workspace_id=${ctx.continuation.workspaceId})` : '';
        const r = await turn.explore(`${args.question}${wsHint}`);
        const text = String(r?.text || '').trim();
        return text ? `Explorer's answer:\n${text}` : 'The explorer found nothing to say — search yourself with grep.';
      },
    },
    {
      name: 'project_note',
      brief: 'Write down a project convention or command for every later task.',
      description: 'Add one line to the project\'s VEXYLINE.md (made when missing): a convention, a command that works ("tests: cargo test -p core"), a decision, something not to touch. Every assistant working on this project reads it at the start. Only lasting facts, not progress.',
      parameters: { type: 'object', properties: { note: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['note'] },
      activity: () => tx('steps.projectNote', 'Noting it for the project'),
      async run(args) {
        const wsId = args.workspace_id || ctx.continuation?.workspaceId;
        if (!wsId || !workspaces().some(w => w.id === wsId)) return 'Which workspace? Pass workspace_id.';
        const r = await addProjectNote(wsId, args.note);
        return r.added ? 'Noted in VEXYLINE.md — every later task reads it.' : 'Already noted.';
      },
    },
    {
      name: 'grep',
      brief: 'Find lines in a workspace by regular expression (with the lines around them).',
      description: 'Search a workspace\'s text files with a regular expression (JavaScript syntax) and get each hit with line numbers and `context` lines around it. The FIRST tool for "where is X defined / used": then read_file only the range you need. glob narrows files ("src/**/*.js", "*.{rs,toml}", "lib/"). literal: true for a plain string. For big projects and tracing dependencies (who calls this, what breaks if it changes) use the project map tools instead.',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string' },
          workspace_id: { type: 'string', description: 'Default: the workspace this task works in' },
          glob: { type: 'string' },
          context: { type: 'integer', description: 'Lines before and after each hit (0–8, default 2)' },
          ignore_case: { type: 'boolean' },
          literal: { type: 'boolean' },
          max: { type: 'integer', description: 'Most hits to show (default 60)' },
        },
        required: ['pattern'],
      },
      activity: (a) => tx('steps.grepping', 'Searching the code for {{p1}}', { p1: String(a?.pattern || '').slice(0, 40) }),
      async run(args) {
        const list = workspaces();
        const wsId = args.workspace_id
          ? (list.find(w => w.id === args.workspace_id || w.name === args.workspace_id)?.id || null)
          : ctx.continuation?.workspaceId || (list.length === 1 ? list[0].id : null);
        if (!wsId) return list.length ? `Which workspace? Pass workspace_id: ${list.slice(0, 8).map(w => `${w.name} (${w.id})`).join(', ')}.` : 'There is no workspace yet.';
        if (!list.some(w => w.id === wsId)) return `No workspace ${wsId} (it may have been deleted). list_workspaces shows the ones there are.`;
        const r = await grepWorkspace(wsId, { pattern: args.pattern, literal: !!args.literal, ignoreCase: !!args.ignore_case, glob: args.glob, context: args.context ?? 2, max: Math.max(1, Math.min(200, parseInt(args.max, 10) || 60)) });
        return grepText(r, { pattern: args.pattern });
      },
    },
    {
      name: 'read_file',
      brief: 'Read lines of a project file (numbered).',
      description: 'Read a project file by path in bounded numbered pages. On Continue, the last file and position are used when omitted. Use map_open for other paths.',
      parameters: {
        type: 'object',
        properties: {
          map: { type: 'string', description: 'Project map id (default: the only/latest project)' },
          workspace_id: { type: 'string', description: 'Or the workspace (an app project\'s from open_app)' },
          path: { type: 'string', description: 'File path as in the map' },
          from_line: { type: 'integer', description: 'First line (default 1)' },
          from_char: { type: 'integer', description: 'Character offset within a long line (default 0)' },
          to_line: { type: 'integer', description: 'Last line (default from_line + 80)' },
        },
        required: [],
      },
      activity: (a) => tx('steps.reading', 'Reading {{p1}}', { p1: String(a?.path || '').split('/').pop() }),
      async run(args, turn) {
        const r = await resolveFile(args, ctx);
        if (r.error) return r.error;
        const text = await readFile(r.map.scopeId, r.path);
        if (text == null) return `No file ${r.path} in ${r.map.title}.`;
        const revision = sha256(text);
        const stale = await freshness(r.map, r.path, text, revision);
        if (stale) return stale;
        const cursor = ctx.continuation?.id
          ? await getContinuationSource(ctx.continuation.id, `${r.map.scopeId}:${r.path}`) : null;
        const explicit = args.from_line != null || args.from_char != null;
        if (!explicit && cursor?.revision && cursor.revision !== revision) {
          return `The saved reading position for ${r.path} is stale because the file changed. Read it again with an explicit from_line.`;
        }
        const from = Math.max(1, parseInt(args.from_line ?? cursor?.nextLine, 10) || 1);
        const fromChar = Math.max(0, parseInt(args.from_char ?? (args.from_line != null ? 0 : cursor?.nextChar), 10) || 0);
        const to = parseInt(args.to_line, 10) || from + 80;
        // Already in the WORKING SET, unchanged: a pointer, not the text again.
        const wset = turn?.workingSet;
        const rev = revisionOf(text);
        const have = wset && !fromChar ? wset.covers(r.map.scopeId, r.path, { revision: rev, from, to }) : null;
        if (have) return `${r.path} lines ${from}–${to}: already in your WORKING SET (revision ${rev}, unchanged) — use it there; reading it again adds nothing.`;
        const out = numbered(text, { from, fromChar, to, maxChars: 7000 });
        if (out.to < from) return `${r.path}: all ${out.total} lines have been read.`;
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, {
          id: r.map.scopeId, projectId: r.map.meta?.projectId || null,
        });
        ctx.continuation = await recordSourceRead(ctx.continuation, {
          sourceKind: 'file', workspaceId: r.map.scopeId, path: r.path, title: r.path,
          fromLine: from, toLine: out.to, nextLine: out.nextLine, nextChar: out.nextChar,
          totalLines: out.total, revision,
        });
        const content = `${r.path} (lines ${out.from}-${out.to} of ${out.total}) · workspace_id=${r.map.scopeId} · revision ${revisionOf(text)}\n${out.text}${out.more ? `\n[… more: read_file from_line=${out.nextLine}${out.nextChar ? ` from_char=${out.nextChar}` : ''}]` : ''}`;
        // The step opens exactly the lines that were read (round 33 C3).
        turn?.inspect?.({ kind: 'lines', workspaceId: r.map.scopeId, path: r.path, from: out.from, to: out.to });
        wset?.touch(r.map.scopeId, r.path, text, { revision: rev, from: out.from, to: out.to });
        return content;
      },
    },
    {
      name: 'edit_file',
      brief: 'Edit lines of a project file; returns only the changed lines.',
      description: 'Change a project file by line numbers from read_file. edits: [{from_line, to_line, replace, expect}] replaces lines (expect = the first line as you read it; the edit is refused if it changed), [{after_line, insert}] inserts, [{find, replace}] replaces a unique passage. All edits refer to the file as read, are applied together, and nothing is applied if one is refused. Never resend the whole file.',
      parameters: {
        type: 'object',
        properties: {
          map: { type: 'string', description: 'Project map id' },
          workspace_id: { type: 'string', description: 'Or the workspace (an app project\'s from open_app)' },
          path: { type: 'string', description: 'File path' },
          edits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from_line: { type: 'integer' }, to_line: { type: 'integer' }, replace: { type: 'string' },
                expect: { type: 'string' }, after_line: { type: 'integer' }, insert: { type: 'string' }, find: { type: 'string' },
              },
            },
          },
          base_revision: { type: 'string', description: 'The revision read_file showed. If the file changed since, nothing is applied.' },
          request_id: { type: 'string', description: 'Optional: the same id on a retry returns the first result (no second change).' },
        },
        required: ['path', 'edits'],
      },
      activity: (a) => tx('steps.editing', 'Editing {{p1}}', { p1: String(a?.path || '').split('/').pop() }),
      async run(args, turn) {
        const r = await resolveFile(args, ctx);
        if (r.error) return r.error;
        const text = await readFile(r.map.scopeId, r.path);
        if (text == null) return `No file ${r.path}.`;
        const stale = await freshness(r.map, r.path, text);
        if (stale) return stale;
        const ws0 = { id: r.map.scopeId, name: r.map.title };
        if (args.base_revision && args.base_revision !== revisionOf(text)) {
          return writeResult(ws0, r.path, { conflict: true, revision: revisionOf(text) });
        }
        const res = applyEdits(text, Array.isArray(args.edits) ? args.edits : []);
        if (res.rejected.length) {
          return `Nothing changed:\n${res.rejected.map(x => `- ${x.error}${x.current ? `\n  now:\n${x.current}` : ''}`).join('\n')}`;
        }
        // Who depends on what this edit touches — read from the map BEFORE it is re-mapped.
        const impact = await impactOf({ mapId: r.map.id, path: r.path, ranges: res.applied.map(a => ({ from: a.from, to: Math.max(a.from, a.to) })) }).catch(() => []);
        // Through the change journal: this reply's edits form ONE change set
        // (workspace_history / undo_change / checkpoints).
        ctx.changeSet = ctx.changeSet || newChangeSet();
        const w = await writeTracked(r.map.scopeId, r.path, res.text, { changeSet: ctx.changeSet, label: `${ctx.assistant?.name || 'Assistant'}: edits`, actor: ctx.assistant?.name || 'assistant', requestId: args.request_id || null });
        if (w.replayed) return writeResult(ws0, r.path, w);
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, { id: r.map.scopeId, projectId: r.map.meta?.projectId });
        ctx.continuation = await recordProjectAction(ctx.continuation, { tool: 'edit_file', path: r.path });
        const revs = await loadRevisions(r.map.scopeId);
        revs.push({ path: r.path, at: new Date().toISOString(), by: ctx.assistant?.id || null, applied: res.applied });
        saveRevisions(r.map.scopeId, revs);
        // Only THIS file is re-mapped; the rest of the map is untouched.
        await updateProjectFile(r.map, r.path, res.text).catch(() => {});
        const shown = res.hunks.join('\n…\n').split('\n').slice(0, MAX_LINES_OUT).join('\n');
        const affected = impact.filter(x => x.callers.length)
          .map(x => `${x.symbol.type} ${x.symbol.meta?.qualified || x.symbol.title} is used by: ${x.callers.slice(0, 6).map(c => `${c.node.type === 'file' ? c.node.title : `${c.node.meta?.qualified || c.node.title} (${c.node.contentRef}:${c.node.lineFrom})`}`).join(', ')}${x.callers.length > 6 ? ` +${x.callers.length - 6}` : ''}`);
        const rules = (ctx.continuation?.constraints || []).slice(-4).map(c => `- ${c.text}`);
        const content = [
          `${res.applied.length} change(s) to ${r.path} · workspace_id=${r.map.scopeId} · revision ${w.previous} → ${w.revision} · change set ${w.changeSet || "—"} · +${w.added || 0} −${w.removed || 0} lines. Now:\n${shown}`,
          affected.length ? `Check these callers if a signature or behaviour changed:\n${affected.join('\n')}` : '',
          rules.length ? `Constraints in force:\n${rules.join('\n')}` : '',
        ].filter(Boolean).join('\n\n');
        if (w.changeSet) turn?.inspect?.({ kind: 'diff', workspaceId: r.map.scopeId, path: r.path, changeSet: w.changeSet, changeId: w.changeId || null });
        // The working set shows the file AS IT IS NOW, with the changed lines.
        const lo = Math.min(...res.applied.map(a => a.from || 1));
        const hi = Math.max(...res.applied.map(a => a.newTo || a.from || 1));
        turn?.workingSet?.update(r.map.scopeId, r.path, res.text, { revision: w.revision, around: [lo, hi] });
        return content;
      },
    },
    {
      name: 'undo_file_edit',
      brief: 'Undo the last edit to a project file.',
      description: 'Revert the most recent edit_file on a file, exactly.',
      parameters: { type: 'object', properties: { map: { type: 'string' }, path: { type: 'string' } }, required: ['path'] },
      activity: () => tx('steps.undoingAFileEdit', 'Undoing a file edit'),
      async run(args) {
        const r = await resolveFile(args, ctx);
        if (r.error) return r.error;
        const revs = await loadRevisions(r.map.scopeId);
        const i = revs.map(x => x.path).lastIndexOf(r.path);
        if (i < 0) return 'No recorded edit to undo for that file.';
        const text = await readFile(r.map.scopeId, r.path);
        const back = revertEdits(text, revs[i].applied);
        if (back.error) return back.error;
        await writeTracked(r.map.scopeId, r.path, back.text, { label: `${ctx.assistant?.name || 'Assistant'}: undo edit`, actor: ctx.assistant?.name || 'assistant' });
        ctx.continuation = await recordProjectAction(ctx.continuation, { tool: 'undo_file_edit', path: r.path });
        const [undone] = revs.splice(i, 1);
        saveRevisions(r.map.scopeId, revs);
        await updateProjectFile(r.map, r.path, back.text).catch(() => {});
        return `Undone in ${r.path}:\n${unifiedDiff(undone.applied).split('\n').slice(0, MAX_LINES_OUT).join('\n')}`;
      },
    },
  ];
  },
};
