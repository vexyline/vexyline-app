import { t as tx } from '../../../i18n';
import { fileShapes, describeShape } from '../../map/shape';
import { listFiles } from '../../workspace/storage';
/**
 * APPS — what an assistant needs to make an app or CHANGE an existing one.
 *
 *   list_apps    the App entries it may see: id, title, one page or a project
 *   open_app     an app → a PROJECT (a one-page app becomes one: its page is
 *                index.html), mapped, selected for this task; returns its
 *                outline (entry, libraries, modules and what each imports,
 *                files) and its problems. Then read_file / edit_file /
 *                write_file with its workspace_id, as for any project.
 *   check_app    build it and list what is wrong (missing modules, relative
 *                imports, libraries not declared, JSX, the entry, cut-off files)
 *                — then RUN it (services/apps/smoke): what rendered, runtime
 *                errors. Its last line is the verdict the reply must match.
 *
 * The group ("apps") also loads the files, maps and workflows abilities, so
 * create_app_project / read_file / edit_file / write_file are all there.
 */
import { appGetState } from '../../appState';
import { canAccess } from '../../../features/notebook/access';
import { makeAppProject } from '../../apps/appProject';
import { readAppFiles, appPage } from '../../apps/appPage';
import { smokeApp, smokeText, smokeOk } from '../../apps/smoke';
import { syntaxProblem } from '../../apps/inspect';
import { checkApp } from '../../apps/inspect';
import { ensureProjectMap } from '../../map';
import { bindProjectWorkspace } from '../projectContinuation';
import { revisionOf } from '../../workspace/journal';
import { readSharedAppData, readAppStats, writeAppRequest } from '../../apps/bridge';
import { appDispatchAction } from '../../appState';
import { patchArtifact } from '../../../store/slices/notebookSlice';
import { appActionsIn, listAppActions, runAppAction } from '../../apps/appActions';
import { saveGenerated } from './images';

const appsFor = (ctx) => (appGetState().notebook?.artifacts || [])
  .filter(a => a.type === 'app' && canAccess(a, { assistantId: ctx.assistant?.id, roomId: ctx.roomId }))
  .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

function findApp(ctx, ref) {
  const list = appsFor(ctx);
  if (!ref) return list.find(a => a.roomId === ctx.roomId) || list[0] || null;
  const want = String(ref).trim().toLowerCase();
  return list.find(a => a.id === ref) || list.find(a => String(a.title || '').trim().toLowerCase() === want)
    || list.find(a => String(a.title || '').toLowerCase().includes(want)) || null;
}

/** The data inside the app's files (lists of items and their keys): adding
 *  content = inserting items of the same shape — never rewriting the file. */
function dataLines(files) {
  const lines = [];
  for (const [path, text] of Object.entries(files || {})) {
    for (const s of fileShapes(path, text)) lines.push(`${path}: ${describeShape(s)}`);
    if (lines.length >= 12) break;
  }
  return lines.length ? `Data in the files (add entries of the same shape with edit_file; keep data in its own module):\n  ${lines.join('\n  ')}` : '';
}

function outlineText(app, wsId, files, check) {
  const o = check.outline;
  const libs = Object.entries(o.libraries).map(([k, v]) => `${k} → ${v}`).join('\n  ') || '(none)';
  const mods = o.modules.map(m => `${m.path} (${m.lines} lines)${m.imports.length ? ` imports: ${m.imports.join(', ')}` : ''}`).join('\n  ') || '(none)';
  const fileLines = o.files.map(f => `${f.path} · ${f.chars} chars · ${revisionOf(files[f.path])}`).join('\n  ');
  return [
    `App "${app.title}" (entry ${app.id}) — a ${o.kind === 'module' ? 'MODULE project (React, no build step)' : 'PAGE project (index.html + its local files)'}; workspace_id=${wsId}.`,
    `Entry: ${o.entry}`,
    o.kind === 'module' ? `Libraries (app.json imports):\n  ${libs}\nModules:\n  ${mods}` : '',
    `Files (path · size · revision):\n  ${fileLines}`,
    dataLines(files),
    check.problems.length ? `Problems now:\n- ${check.problems.join('\n- ')}` : 'No problems found.',
    `To change it: read_file(workspace_id="${wsId}", path) → edit_file(workspace_id, path, edits, base_revision) for small changes, write_file for a new or rewritten file (one file per call). ${o.kind === 'module' ? 'Import modules as "@app/<path>"; libraries only from app.json.' : 'Split a long page into files: <link rel="stylesheet" href="styles.css">, <script src="app.js"></script> are inlined when it runs.'} Then check_app. Never rewrite the whole app to change a part, and never put an app in a document.`,
  ].filter(Boolean).join('\n');
}

export default {
  id: 'apps',
  applies: (ctx) => !!ctx.assistant,
  system: (ctx) => (ctx.toolsOffered
    ? 'Apps: an app is an App entry — NEVER a document (a report ABOUT an app is a document). New: create_app_project (modules) or create_app (one page) — START AT ONCE: it makes its own workspace, so never ask for a path, a file or which workspace, and never "create a file" without saving it (round 82: Vexy asked for paths four times and saved nothing). Placeholders are fine when details are missing; say which to replace. Change an EXISTING one only when the person names it: open_app first, then edit file by file. A page, presentation or landing page "in Vexyline" is an app. Pictures it needs: generate them, then use them in it. ONE app per request: extend it, never start a second. Build in steps that each run (visible first, then features), check_app after each. Say "works" only when check_app in THIS reply said VERIFIED; else say what is untested. Keep going until done or blocked — never stop to ask for "continue". Read the "Building apps" guide.'
    : null),
  tools: (ctx) => [
    {
      name: 'list_apps', brief: 'The App entries you can see.',
      description: 'List App entries: id, title, whether it is one page or a project, its conversation.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.listingApps', 'Looking at the apps'),
      async run() {
        const list = appsFor(ctx);
        if (!list.length) return 'No apps yet. create_app_project starts one.';
        // Round 157: a one-page app's actions show at once (read from its text); a project's — use_app lists them.
        return list.slice(0, 30).map(a => {
          const acts = a.workspaceId ? [] : appActionsIn(a.content);
          return `${a.id} · ${a.title} · ${a.workspaceId ? `project (workspace_id=${a.workspaceId})` : a.url ? 'a site' : 'one page'}${acts.length ? ` · actions: ${acts.join(', ')} (use_app)` : ''}${a.roomId === ctx.roomId ? ' · from this conversation' : ''}`;
        }).join('\n');
      },
    },
    {
      name: 'read_app_data', brief: 'Read what an app saved and shared (scores, progress, logs).',
      description: 'Read the data an app saved on this phone and SHARED with assistants (vexy.storage.share in the app) — e.g. "how am I doing in my vocabulary app?". Also how it is used (launches, time). The person can turn this off in the app\'s settings.',
      parameters: { type: 'object', properties: { app: { type: 'string', description: 'App entry id or title' }, key: { type: 'string', description: 'One key (default: all shared)' } } },
      activity: (a) => tx('steps.readingAppData', 'Reading the app\'s data {{p1}}', { p1: a?.app || '' }),
      async run(args) {
        const app = findApp(ctx, args.app);
        if (!app) return `No app "${args.app || ''}". list_apps shows the ones you can see.`;
        const r = readSharedAppData(app);
        if (!r.allowed) return `The person turned off assistant access to "${app.title}"'s data (its settings → Assistants can read shared data).`;
        const stats = readAppStats(app.id);
        const use = stats.launches ? `Used: ${stats.launches} launch(es), ${Math.round((stats.totalSeconds || 0) / 60)} min in all, last ${stats.lastOpened || '—'}.` : 'Not opened yet on this phone.';
        const keys = Object.keys(r.data);
        const takes = r.accepts?.length ? `\nIt takes requests (send_to_app) in: ${r.accepts.join(', ')}.` : '';
        if (!keys.length) return `${use}
"${app.title}" shares no data with assistants${r.keys.length ? ` (it keeps: ${r.keys.slice(0, 20).join(', ')} — private)` : ''}. To change the app so it does: vexy.storage.share('key') after saving it (see the "App data" part of Building apps).`;
        const pick = args.key ? (keys.includes(args.key) ? { [args.key]: r.data[args.key] } : null) : r.data;
        if (!pick) return `"${args.key}" is not shared. Shared: ${keys.join(', ')}.`;
        const text = JSON.stringify(pick, null, 1);
        return `${use}
Shared data of "${app.title}":
${text.length > 8000 ? `${text.slice(0, 8000)}\n… (cut; ask for one key)` : text}${takes}`;
      },
    },
    {
      name: 'send_to_app', brief: 'Send a request to an app that accepts them (it applies it itself).',
      description: 'Write a request (JSON) into an app\'s key that the app ACCEPTS from assistants (vexy.storage.accept in the app) — e.g. an interior generator\'s "requests": { "style": "Old library", "size": 2 }. read_app_data first: it says which keys the app accepts and usually what they take. The app reads and applies it; read_app_data again to see the result.',
      parameters: { type: 'object', properties: { app: { type: 'string', description: 'App entry id or title' }, key: { type: 'string' }, value: { type: 'object', description: 'The request (JSON)' } }, required: ['app', 'key', 'value'] },
      activity: (a) => tx('steps.sendingToApp', 'Sending a request to {{p1}}', { p1: a?.app || '' }),
      async run(args) {
        const app = findApp(ctx, args.app);
        if (!app) return `No app "${args.app || ''}". list_apps shows the ones you can see.`;
        let value = args.value;
        if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* text as it is */ } }
        const r = writeAppRequest(app, args.key, value);
        if (r.ok) return `Sent to "${app.title}" (${args.key}). It applies it while it is open; read_app_data shows the result.`;
        if (r.why === 'off') return `The person turned off assistant access to "${app.title}"'s data.`;
        if (r.why === 'notAccepted') { const acc = readSharedAppData(app).accepts || []; return `"${app.title}" does not take requests in "${args.key}"${acc.length ? ` — it accepts: ${acc.join(', ')}` : ' (it accepts none)'}.`; }
        return r.why === 'tooBig' ? 'That request is too big for an app (20 000 characters at most).' : 'The request must be JSON.';
      },
    },
    {
      // Round 157 — "I ask some assistant that have access to this artifact app to generate such card with some
      // text and it just uses this app": an app's own actions (vexy.actions.define), run off screen.
      name: 'use_app', brief: "Use an app's own actions (make a card with it, convert, calculate…) — off screen.",
      description: "Use what an app can do for you: it declares actions with vexy.actions.define (list_apps shows them). Without `action`: the app's actions and what each takes. With `action` and `args`: the app runs OFF SCREEN (nothing opens; it cannot reach the person's data), the action runs, and you get its result — a PICTURE is saved to the Library and shown on your reply; text or data comes back to you. Use the app's own words for the args (read its actions first). To give an app an action it lacks, change the app (open_app) to call vexy.actions.define.",
      parameters: { type: 'object', properties: { app: { type: 'string', description: 'App entry id or title' }, action: { type: 'string' }, args: { type: 'object', description: 'What the action takes (its parameters)' } }, required: ['app'] },
      activity: (a) => tx('steps.usingApp', 'Using {{p1}}', { p1: a?.app || '' }),
      async run(args, turn) {
        const app = findApp(ctx, args.app);
        if (!app) return `No app "${args.app || ''}". list_apps shows the ones you can see.`;
        if (app.appPermissions?.assistantData === false) return `The person turned off assistant access to "${app.title}".`;
        if (app.url && !app.workspaceId) return `"${app.title}" is a site (${app.url}), not an app that runs here — its actions cannot be used.`;
        let built;
        try { built = await appPage(app); } catch (e) { return `Could not build "${app.title}": ${e?.message || e}`; }
        if (built.engine && built.engine !== 'web') return `"${app.title}" is a ${built.engine} app — actions run only in web apps (a page or React project).`;
        if (!args.action) {
          const l = await listAppActions(built.html);
          if (!l.ok) return `Could not run "${app.title}" off screen: ${l.why}.`;
          // A project's actions are known once it ran: its info sheet says it is a tool.
          if (app.workspaceId) { const names = l.actions.map(x => x.name); if (JSON.stringify(names) !== JSON.stringify(app.toolActions || [])) appDispatchAction(patchArtifact({ id: app.id, toolActions: names })); }
          if (!l.actions.length) return `"${app.title}" declares no actions${l.errors?.length ? ` (it showed errors: ${l.errors.join('; ')})` : ''}. To give it one: open_app, then in its code vexy.actions.define('name', { description, parameters }, async (args) => ({ image: canvas, text })) — see "Actions for assistants" in Building apps.`;
          return `"${app.title}" can do:\n${l.actions.map(a => `- ${a.name}: ${a.description || '(no description)'}${a.parameters ? ` — takes ${JSON.stringify(a.parameters).slice(0, 600)}` : ''}`).join('\n')}`;
        }
        let a = args.args;
        if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = { text: a }; } }
        const r = await runAppAction(built.html, String(args.action), a && typeof a === 'object' ? a : {}, { signal: turn?.signal });
        if (!r.ok) return `"${app.title}" → ${args.action}: not done — ${r.why}${r.actions?.length ? ` (its actions: ${r.actions.join(', ')})` : ''}${r.errors?.length ? `; errors: ${r.errors.join('; ')}` : ''}.`;
        const parts = [];
        if (r.image) {
          const title = r.title || `${app.title} — ${args.action}`;
          const id = saveGenerated({ b64: r.image.b64, ext: r.image.ext, title, roomId: ctx.roomId, assistantId: ctx.assistant?.id || null,
            generation: { model: `app: ${app.title}`, prompt: JSON.stringify(a || {}).slice(0, 1500), app: app.id, action: String(args.action) } });
          turn?.attach?.([id]);
          parts.push(`a picture (${Math.round(r.image.bytes / 1024)} KB), saved to the Library as "${title}" (${id}) and shown on your reply`);
        }
        if (r.text) parts.push(`text:\n${r.text}`);
        if (r.data) parts.push(`data: ${r.data}`);
        return `"${app.title}" → ${args.action}: ${parts.length ? parts.join('\n') : 'done (it returned nothing)'}.`;
      },
    },
    {
      name: 'open_app', brief: 'Open an app to change it: its files, modules, imports, problems.',
      description: 'Open an existing app for editing. A one-page app becomes a project first (its page → index.html; nothing is lost). Returns the workspace_id, the outline (entry, libraries, modules and their imports, files with revisions) and current problems. Omit app to open the latest app of this conversation.',
      parameters: { type: 'object', properties: { app: { type: 'string', description: 'App entry id or title' } } },
      activity: (a) => tx('steps.openingApp', 'Opening the app {{p1}}', { p1: a?.app || '' }),
      async run(args) {
        const app = findApp(ctx, args.app);
        if (!app) return `No app "${args.app || ''}". list_apps shows the ones you can open.`;
        const p = await makeAppProject(app, { actor: ctx.assistant?.name || 'assistant' });
        const ws = { id: p.wsId, projectId: p.projectId, name: app.title };
        await ensureProjectMap(ws).catch(() => null);
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, ws);
        const files = await readAppFiles(p.wsId);
        const check = checkApp(files);
        // Its Markdown pages: README.md is shown on the start screen, and its
        // links to the other .md files open there — keep them current.
        const docs = (listFiles(p.wsId) || []).map(f => f.path).filter(x => /\.md$/i.test(x) && !x.startsWith('.vexyline/')).slice(0, 20);
        const docsLine = docs.length
          ? `\nDocs: ${docs.join(', ')} — README.md is shown on the app's start screen; its links to these .md files open there. Read them (read_file) for what the app is meant to do.`
          : '\nDocs: none. Write a short README.md (what it is, how to use it): it is shown on the app\'s start screen; link other .md pages from it.';
        return outlineText(app, p.wsId, files, check) + docsLine + (p.already ? '' : '\n(It was one page; it is now a project — the entry keeps working.)');
      },
    },
    {
      name: 'check_app', brief: 'Build an app, run it, and list what is wrong.',
      description: 'Check an app: missing modules, relative imports, libraries not in app.json, JSX, a missing entry, files index.html refers to, files that look cut off — then RUN it for a few seconds and report what rendered and every runtime error. The last line is the verdict (VERIFIED / NOT VERIFIED); report exactly that. Run it after every change.',
      parameters: { type: 'object', properties: { app: { type: 'string', description: 'App entry id or title (default: the one opened)' }, run: { type: 'boolean', description: 'false: only the static checks (default true)' } } },
      activity: () => tx('steps.checkingApp', 'Checking the app'),
      async run(args) {
        const app = args.app ? findApp(ctx, args.app)
          : (appsFor(ctx).find(a => a.workspaceId && a.workspaceId === ctx.continuation?.workspaceId) || findApp(ctx, null));
        if (!app) return 'Which app? list_apps.';
        let problems = [];
        let summary = '';
        if (app.workspaceId) {
          const files = await readAppFiles(app.workspaceId);
          const c = checkApp(files);
          problems = c.problems;
          summary = `${c.outline.modules.length} module(s), ${c.outline.files.length} file(s)`;
        } else {
          const html = String(app.content || '');
          if (!html.trim()) problems.push('The page is empty.');
          [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].forEach((m, n) => { const syn = syntaxProblem(m[1]); if (syn) problems.push(`inline script ${n + 1}: ${syn}.`); });
          if (/<html[\s>]/i.test(html) && !/<\/html>\s*$/i.test(html.trim())) problems.push('The page does not end with </html> — it looks cut off (append_to_entry the rest).');
          summary = `one page, ${html.length} characters`;
        }
        const head = problems.length ? `"${app.title}" (${summary}) has ${problems.length} problem(s):\n- ${problems.join('\n- ')}` : `"${app.title}" builds: ${summary}, no static problems.`;
        if (args.run === false) return `${head}\nNOT VERIFIED: not run.`;
        // The run: the page as the person would get it.
        let built = null;
        try { built = await appPage(app); } catch (e) { return `${head}\nCould not build the page: ${e?.message || e}\nNOT VERIFIED.`; }
        const engine = built?.engine || 'web';
        // A Bevy game is Rust compiled elsewhere: the phone checks that its
        // build is there, it cannot compile or run the Rust (skills: bevy-*).
        if (engine === 'bevy') {
          const bp = built.problems || [];
          return `${head}\nBevy game (${built.bevy?.version ? `Bevy ${built.bevy.version}` : 'Bevy version not pinned in app.json'}): ${bp.length ? `\n- ${bp.join('\n- ')}` : `${built.bevy.game} and ${built.bevy.wasm} are there.`}\nNOT VERIFIED on the phone: Rust is compiled on a computer or the host (node server/agent-worker/bevy-build.mjs --dir <project>); say what was built and that the person should open it to see it run.`;
        }
        const smoke = await smokeApp(built?.html || '', { waitMs: engine === 'canvas' ? 2000 : 2500 }).catch(e => ({ ran: false, why: e?.message || String(e) }));
        const ok = !problems.length && smokeOk(smoke, engine);
        return `${head}\n${smokeText(smoke, engine)}\n${ok ? 'VERIFIED: it builds and comes up without errors (interactions are not tested — say so).' : 'NOT VERIFIED: fix the above before saying it works.'}`;
      },
    },
  ],
};
