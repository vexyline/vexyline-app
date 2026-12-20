import { placeFor } from '../place';
import { t as tx } from '../../../i18n';
/**
 * Files for the user — any kind, from every assistant.
 *
 *   make_file   create a file in the assistant's OWN workspace (made on first
 *               use) or a workspace it works in: text of any format, a Word
 *               file from Markdown, a .zip of workspace files, or bytes
 *               (base64, e.g. what a script produced) — and link it on the reply
 *   send_file   link a file that already exists in a workspace on the reply
 *   list_my_files  what is in the assistant's own workspace
 *
 * A linked file is NOT a Notebook entry: the reply carries it (tap → inspect,
 * download, share); it lives in the workspace.
 */
import { workspaceMatches } from '../../workflows/engine';
import { ensureOwnWorkspace, makeFile, kindFor, fileAttachment, fileSize, ownWorkspaceId } from '../../files/assistantFiles';
import { listFiles } from '../../workspace/storage';
import { appDispatchAction } from '../../appState';
import { addArtifact, patchArtifact } from '../../../store/slices/notebookSlice';
import { appGetState } from '../../appState';
import { scaffoldFiles, scaffoldCanvasFiles } from '../../apps/buildApp';
import { createAppProject } from '../../apps/appProject';
import { templateFiles } from '../../apps/templates';
import { celebrate } from '../../../ui/celebrate';

/** Round 140: the very first app made on this device gets a little confetti (once; reduce motion: none). */
const noAppsYet = () => !(appGetState().notebook?.artifacts || []).some(x => x.type === 'app');

import { checkScene, parseScene, sceneContent, modelOf, stepScene } from '../../model3d/scene';
import { requestViews, requestMap, cleanViews, viewLabel } from '../../model3d/snapshots';

const APP_PART = 6000;      // per call: what fits a reply comfortably
const APP_MAX = 400000;     // a whole single-page app
import { generateLocalId } from '../../../utils/guestId';

const O = (props, required = []) => ({ type: 'object', properties: props, required });
const fmt = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** The workspace a call means: the one named, else the assistant's own. */
async function target(ctx, ref) {
  if (ref) {
    const m = workspaceMatches(ref);
    if (m.length === 1) return m[0];
    return { error: m.length ? `"${ref}" matches several workspaces; pass its workspace_id.` : `No workspace "${ref}". Omit it to use your own files workspace.` };
  }
  return ensureOwnWorkspace(ctx.assistant, { roomId: ctx.roomId });
}

export default {
  id: 'files',
  applies: (ctx) => !!ctx.assistant,
  system: (ctx) => (ctx.toolsOffered
    ? 'Files: to GIVE the user a file of any kind (.zip, .docx Word file, .csv, .md, .json, a script…), call make_file — it is created in your own files workspace (made the first time) and linked on your reply, where the user can open, download and share it. A .docx is written from Markdown; a .zip packs workspace files (files: [paths]); bytes a script made go in as content_base64. send_file links a file that already exists in a workspace. Do not paste a file\'s whole content into the reply when the user asked for the file. An app (a page with buttons, a calculator, a game, a small tool): create_app — one HTML document that runs in the Library; follow the "Building apps" guide.'
    : null),
  tools: (ctx) => [
    {
      name: 'make_file', brief: 'Create a file of any kind (.zip, .docx, .csv, .md…) and link it on the reply.',
      description: 'Create (or replace) a file and link it on your reply. Kinds by extension: .docx → content is Markdown, written as a Word file; .zip → packs the workspace files listed in `files` (paths or folder prefixes; all files when omitted); any other extension → content as text. Bytes (any binary, e.g. from run_script) → content_base64. Goes into your own files workspace unless workspace_id names another.',
      parameters: O({
        path: { type: 'string', description: 'File name or path, e.g. "report.docx", "data/table.csv", "bundle.zip"' },
        content: { type: 'string', description: 'Text, or Markdown for a .docx' },
        content_base64: { type: 'string', description: 'Raw bytes, base64' },
        files: { type: 'array', items: { type: 'string' }, description: 'For a .zip: workspace paths or folders to include' },
        title: { type: 'string', description: 'Document title (.docx)' },
        workspace_id: { type: 'string', description: 'Another workspace (default: your own files workspace)' },
        send: { type: 'boolean', description: 'Link it on the reply (default true)' },
      }, ['path']),
      activity: (a) => tx('steps.makingFile', 'Making {{p1}}', { p1: a?.path || 'a file' }),
      async run(args, turn) {
        const ws = await target(ctx, args.workspace_id);
        if (ws.error) return ws.error;
        const kind = kindFor(args.path, { hasBase64: !!args.content_base64 });
        if (kind === 'text' && args.content == null) return 'Give the file\'s content (or content_base64 for bytes).';
        if (kind === 'docx' && !String(args.content || '').trim()) return 'A Word file needs content (Markdown).';
        let made;
        try {
          made = await makeFile(ws.id, { path: args.path, kind, content: args.content ?? '', base64: args.content_base64, files: args.files, title: args.title || '', actor: ctx.assistant?.name || 'assistant' });
        } catch (e) { return `Could not make ${args.path}: ${e?.message || e}`; }
        const linked = args.send !== false;
        if (linked) turn?.attachFiles?.([fileAttachment(ws.id, made.path, { size: made.size })]);
        return `Made ${made.path} (${fmt(made.size)}) in "${ws.name}" (workspace_id=${ws.id}).${linked ? ' It is linked on your reply — the user can open, download or share it; just mention it briefly.' : ''}`;
      },
    },
    {
      name: 'send_file', brief: 'Link an existing workspace file on the reply.',
      description: 'Link a file that already exists in a workspace (yours by default) on your reply, so the user can open, download or share it.',
      parameters: O({ path: { type: 'string' }, workspace_id: { type: 'string' } }, ['path']),
      activity: (a) => tx('steps.sendingFile', 'Sending {{p1}}', { p1: a?.path || 'a file' }),
      async run(args, turn) {
        const ws = await target(ctx, args.workspace_id);
        if (ws.error) return ws.error;
        const size = fileSize(ws.id, args.path);
        if (!size) return `No file "${args.path}" in "${ws.name}". list_my_files (or the workspace tools) show what is there.`;
        turn?.attachFiles?.([fileAttachment(ws.id, args.path, { size })]);
        return `Linked ${args.path} (${fmt(size)}) on your reply.`;
      },
    },
    {
      // Round 83 (asked for): a picture the assistant made (a logo, an image), an audio, a document —
      // from the Library INTO a workspace, to use in an app or a project.
      name: 'copy_to_workspace', brief: 'Copy a Library entry (image, audio, video, file or text) into a workspace file.',
      description: 'Copy a Library entry into a workspace as a file — e.g. a generated image or logo into an app project (assets/logo.png), a recording, a document. `id`: the entry; `path`: where in the workspace (default: its name); `workspace_id`: which workspace (default: your own files workspace; for an app, the workspace_id create_app_project or open_app gave). Text entries are written as .md unless the path says otherwise.',
      parameters: O({ id: { type: 'string' }, path: { type: 'string' }, workspace_id: { type: 'string' } }, ['id']),
      activity: (a) => tx('steps.copyingToWorkspace', 'Copying {{p1}} into the project', { p1: a?.path || 'a file' }),
      async run(args) {
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id);
        if (!a) return 'No Library entry with that id (list_artifacts / search finds it).';
        const ws = await target(ctx, args.workspace_id);
        if (ws.error) return ws.error;
        const src = a.uri || a.fileUri || null;
        const ext = (u) => (String(u || '').split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toLowerCase();
        const base = String(a.title || a.fileName || a.id).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
        const path = String(args.path || (src ? `${base}${ext(src) && !base.endsWith(`.${ext(src)}`) ? `.${ext(src)}` : ''}` : `${base}.md`)).replace(/^\/+/, '');
        if (path.split('/').some(p => p === '..' || p === '')) return `Not a usable path: "${path}".`;
        // eslint-disable-next-line global-require
        const S = require('../../workspace/storage');
        try {
          if (src) {
            // eslint-disable-next-line global-require
            const { File } = require('expo-file-system');
            const f = new File(src);
            if (!f.exists) return 'That entry\'s file is not on this device.';
            S.writeBase64(ws.id, path, await f.base64());
          } else if (typeof a.content === 'string') {
            S.writeFile(ws.id, path, a.content);
          } else return 'That entry has no file or text to copy.';
          S.announceFile?.(ws.id, path);
        } catch (e) { return `Not copied: ${e?.message || e}`; }
        const size = fileSize(ws.id, path);
        return `Copied "${a.title || a.id}" to ${path} in "${ws.name || ws.id}"${size ? ` (${fmt(size)})` : ''}. In an app project, refer to it by that path.`;
      },
    },
    {
      name: 'create_app', brief: 'Make an App entry: a one-file HTML app that runs in the Library (full screen).',
      description: `Save a SMALL app (one page, under ~${Math.round(APP_PART / 1000)} KB per call) as a Library entry of type App: ONE self-contained HTML document (CSS in <style>, JS in <script>). For anything bigger or with several parts, use create_app_project instead (modules, React). A long single page: send a short shell here, then add the rest with append_to_entry, one part per call. Read the "Building apps" skill guide first (use_skill).`,
      parameters: O({ title: { type: 'string' }, folder: { type: 'string', description: 'Optional: an existing Library folder (name or id — list_folders)' }, html: { type: 'string', description: 'The whole HTML document (or its first part)' } }, ['title', 'html']),
      activity: (a) => tx('steps.makingApp', 'Making the app {{p1}}', { p1: a?.title || '' }),
      async run(args, turn) {
        const html = typeof args.html === 'string' ? args.html : '';
        // Say exactly what arrived (an empty argument read as "not HTML" sent
        // the author checking markup nine times).
        if (!html.trim()) return 'Nothing arrived in html (0 characters) — the call carried no page. If the page is long, your reply may have been cut: send a short shell first (under 6000 characters), then append_to_entry in parts.';
        if (html.length > APP_MAX) return `Too large: ${html.length} of at most ${APP_MAX} characters. Use create_app_project (modules) instead.`;
        if (!/<(html|body|div|script|canvas|svg|main|style)\b/i.test(html)) return `This is not HTML: ${html.length} characters arrived, starting "${html.slice(0, 60).replace(/\s+/g, ' ')}…". Send a page (<!doctype html>…).`;
        const id = generateLocalId();
        const place = placeFor(ctx, args.folder || null);   // round 42 A7/A8
        const first = noAppsYet();
        appDispatchAction(addArtifact({
          id, type: 'app', title: String(args.title || 'App').slice(0, 80), content: html,
          createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, origin: 'assistant',
          ...(place.serverId ? { serverId: place.serverId } : {}), ...(place.folderId ? { folderId: place.folderId } : {}),
        }));
        turn?.attach?.([id]);
        if (first) celebrate();
        return `Saved the app "${args.title}" (entry ${id}, ${html.length} characters) — it is on your reply. Add more with append_to_entry(id, text). Link it as [${args.title}](entry:${id}).`;
      },
    },
    {
      // Round 81: "put my timer online" — the same as ⋯ → Put online. Public, so only when asked.
      name: 'put_online', brief: 'Put an app, a website project or an imported web page online at its own address (only when the person asks).',
      description: 'Put a Library entry ONLINE, as it is, at https://NAME.<apps domain> (Vexyline Cloud: NAME.vexy.online): an App (its page), a website project (the folder with its index.html — build it first), or an imported .html page. Anyone with the link can open it, so do this ONLY when the person asked to put it online or publish it. Again for the same entry = update (new files; `name` moves the address). `offline: true` takes it down. Give the person the address from the result.',
      parameters: O({ id: { type: 'string', description: 'The entry id' }, name: { type: 'string', description: 'Optional address name: 3–40 of a–z, 0–9 and single dashes' }, offline: { type: 'boolean' } }, ['id']),
      activity: (a) => (a?.offline ? tx('steps.takingOffline', 'Taking it offline') : tx('steps.puttingOnline', 'Putting it online')),
      async run(args) {
        // eslint-disable-next-line global-require
        const S = require('../../server/sites');
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id);
        if (!a) return 'No entry with that id (list_entries or search_library find it).';
        if (!S.canPutOnline(a)) return 'This entry cannot go online as it is: only an App, a website project or an imported .html page can.';
        const host = S.siteHosts(appGetState(), a)[0];
        if (!host) return 'No host to put it on: the person signs in to Vexyline Cloud or links a host of theirs (Settings → Devices and Connections).';
        try {
          const now = S.siteOf(await S.list(host.id), a);
          if (args.offline) {
            if (!now) return 'It is not online.';
            await S.takeOffline(host.id, now.id);
            appDispatchAction(patchArtifact({ id: a.id, online: null }));
            return `Taken offline: ${now.url} no longer answers.`;
          }
          const site = await S.putOnline(host.id, a, { slug: args.name ? String(args.name).trim().toLowerCase() : null });
          appDispatchAction(patchArtifact({ id: a.id, online: { instanceId: host.id, url: site.url, kind: 'site' } }));
          return `${now ? 'Updated' : 'Online'}: ${site.url} (${site.files} file${site.files === 1 ? '' : 's'}). Anyone with the link can open it; it is a copy — put_online again after changes. ⋯ → Online — where it runs, on the entry, shows it too.`;
        } catch (e) {
          return `Not put online: ${e?.message || e}`;
        }
      },
    },
    {
      name: 'create_app_project', brief: 'Start a modular app (React + modules, no build step) in its own workspace.',
      description: 'Start an app made of MODULES: a workspace with app.json (libraries by exact version), index.html, src/main.js, src/App.js, src/html.js (htm: JSX-like templates without a compiler) and src/styles.css — and an App entry that runs it. Then add or replace modules with write_file (workspace_id from the result), ONE module per call. Modules import each other as "@app/src/…"; libraries by name. Read the "Building apps" guide.',
      parameters: O({ title: { type: 'string' }, folder: { type: 'string', description: 'Optional: an existing Library folder (name or id — list_folders)' }, engine: { type: 'string', enum: ['web', 'canvas', 'bevy'], description: 'web (default): React modules in a web view — forms, text, documents. canvas: drawn by the app (Skia) — 2D games, animation, custom visuals. bevy: a Rust game (Bevy engine → WebAssembly, WebGL2) — 3D, physics, many entities; compiled on a computer or the host, never on the phone (read the "Bevy games" skill first).' }, template: { type: 'string', enum: ['blank', 'game', 'board', 'synth', 'card', 'bevy'], description: 'A working start: game (canvas loop, sprites, score), board (canvas 8×8 with moves — chess, checkers), synth (web audio keyboard), card (a text card maker — headline, looks, sizes — that is also a tool: use_app make_card), bevy (a Bevy 3D scene with a tap). Sets the engine.' } }, ['title']),
      activity: (a) => tx('steps.startingApp', 'Starting the app {{p1}}', { p1: a?.title || '' }),
      async run(args, turn) {
        const title = String(args.title || 'App').slice(0, 80);
        const id = generateLocalId();
        const tpl = args.template && args.template !== 'blank' ? templateFiles(args.template, title) : (args.engine === 'bevy' ? templateFiles('bevy', title) : null);
        const isBevy = !!tpl && /"engine": "bevy"/.test(tpl['app.json'] || '');
        const canvas = tpl ? /"engine": "canvas"/.test(tpl['app.json'] || '') : args.engine === 'canvas';
        const { wsId, projectId } = await createAppProject(id, title, tpl || (canvas ? scaffoldCanvasFiles(title) : scaffoldFiles(title)), { actor: ctx.assistant?.name || 'assistant', label: `${ctx.assistant?.name || 'Assistant'}: new app` });
        const place = placeFor(ctx, args.folder || null);   // round 42 A7/A8: a server room → the server's Library
        const first = noAppsYet();
        appDispatchAction(addArtifact({
          id, type: 'app', title, content: '', workspaceId: wsId, projectId,
          createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, origin: 'assistant',
          ...(place.serverId ? { serverId: place.serverId } : {}), ...(place.folderId ? { folderId: place.folderId } : {}),
        }));
        turn?.attach?.([id]);
        if (first) celebrate();
        if (isBevy) return `Started the BEVY game "${title}" (entry ${id}, workspace_id=${wsId}): ${Object.keys(tpl).join(', ')}. Bevy is pinned in Cargo.toml and app.json — write for THAT version (the "Bevy games" skill and its branches). It does not run until it is built: on a computer or a host task, node server/agent-worker/bevy-build.mjs --dir <project> writes game/game.js and game/game_bg.wasm; then the app opens it. check_app checks the Rust project statically.`;
        if (args.template === 'card') return `Started the card maker "${title}" (entry ${id}, workspace_id=${wsId}): one page, index.html — it already runs, and it is also a TOOL: use_app(app="${title}", action="make_card", args={ headline, line?, label?, kind? quote|check, look? aurora|ocean|sunset|forest|mono|violet, size? 16x9|1x1|4x5|9x16, name?, handle?, footer? }) draws a card off screen and puts the picture on your reply. Its name, @handle and footer are remembered from the app when the person types them there.`;
        if (tpl) return `Started "${title}" from the ${args.template} template (entry ${id}, workspace_id=${wsId}, ${canvas ? 'canvas' : 'web'}): ${Object.keys(tpl).join(', ')}. It already runs. Grow it file by file with write_file / edit_file (one file per call, rules and logic in src/lib/); check_app after changes.`;
        if (canvas) return `Started the CANVAS app "${title}" (entry ${id}, workspace_id=${wsId}) with app.json (engine: canvas), src/theme.js, src/main.js — it already runs (a counter, drawn by Skia). Its logic uses ui.app(state, view) and h(type, props, ...children); see the "Building apps" guide, canvas section. Write modules with write_file(workspace_id="${wsId}", path, content), one per call; import them as "@app/src/…".`;
        return `Started the app "${title}" (entry ${id}, workspace_id=${wsId}) with: app.json, index.html, src/main.js, src/App.js, src/html.js, src/styles.css — it already runs (a counter). Now write the real modules with write_file(workspace_id="${wsId}", path, content), one per call; import them as "@app/src/…". Libraries go in app.json "imports" by exact version (esm.sh URLs).`;
      },
    },
    {
      name: 'append_to_entry', brief: 'Add text to the end of an App or document entry (build big ones in parts).',
      description: 'Append a part to an App entry (its HTML) or a Library document — for pages too long to send in one call. Parts are joined as they are; send them in order.',
      parameters: O({ id: { type: 'string' }, text: { type: 'string' } }, ['id', 'text']),
      activity: () => tx('steps.addingPart', 'Adding a part'),
      async run(args) {
        const text = typeof args.text === 'string' ? args.text : '';
        if (!text) return 'Nothing arrived in text (0 characters).';
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        if (a.workspaceId && a.type === 'app') return 'This app is made of modules: change them with write_file in its workspace.';
        if (typeof a.content !== 'string') return 'That entry cannot be appended to (its text is a file).';
        const next = a.content + text;
        if (next.length > APP_MAX) return `Too large: it would be ${next.length} of at most ${APP_MAX} characters.`;
        appDispatchAction(patchArtifact({ id: a.id, content: next }));
        return `Appended ${text.length} characters (now ${next.length}).`;
      },
    },
    {
      name: 'create_3d_model', brief: 'Make a 3D model entry (Three.js viewer, exports GLB/OBJ/STL…) from a scene of shapes.',
      description: 'Save a 3D MODEL as a Library entry: it opens in a 3D viewer (turn, zoom, full screen) and people export it to GLB, glTF, OBJ, STL, PLY or USDZ. `scene` is JSON: { objects: [{ type: box|sphere|cylinder|cone|torus|torusKnot|plane|capsule|ring|circle|icosahedron|dodecahedron|octahedron|tetrahedron|lathe|extrude|tube|group, name?, position?, rotation? (degrees), scale?, color? or material?, children?, …size fields }], materials?, lights?, background?, animate? }. Units metres, y up. `script` (optional): JavaScript run in the viewer with THREE, scene, root, find(name) for procedural shapes. Other 3D entries are placed with { type: "model", entry: id }; materials take PBR maps (normalMap, roughnessMap… — a generated image as { entry: id }). BUILD IN STEPS: start with the main body, then add parts with update_3d_model(add) — the person watches it grow — and CHECK with look_at_3d_model. `look`: { environment: studio|sky|sunset|night, sun: [azimuth, elevation], bloom 0–2, exposure, fog: { color, density }, quality: "high", ground: grid|shadow|none } for a realistic picture. Read the "3D models" skill first (use_skill).',
      parameters: O({ title: { type: 'string' }, folder: { type: 'string', description: 'Optional: an existing Library folder (name or id — list_folders)' }, scene: { type: 'object', description: 'The scene (or its JSON text)' }, script: { type: 'string', description: 'Optional JavaScript for procedural parts' } }, ['title', 'scene']),
      activity: (a) => tx('steps.making3d', 'Making the 3D model {{p1}}', { p1: a?.title || '' }),
      async run(args, turn) {
        const p = parseScene(args.scene);
        if (p.error) return p.error;
        const c = checkScene(p.scene);
        if (!c.ok) return `Not saved — fix the scene:\n- ${c.errors.join('\n- ')}`;
        const script = typeof args.script === 'string' ? args.script.slice(0, 60000) : '';
        const id = generateLocalId();
        const title = String(args.title || '3D model').slice(0, 80);
        const place = placeFor(ctx, args.folder || null);
        appDispatchAction(addArtifact({
          id, type: 'model3d', title, content: sceneContent(p.scene, script),
          createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, origin: 'assistant',
          ...(place.serverId ? { serverId: place.serverId } : {}), ...(place.folderId ? { folderId: place.folderId } : {}),
        }));
        turn?.attach?.([id]);
        return `Saved the 3D model "${title}" (entry ${id}: ${c.objects} objects, ${c.lights || 'default'} lights${script ? ', a script' : ''}) — it is on your reply. Change it with update_3d_model(id, scene?, script?). Link it as [${title}](entry:${id}).`;
      },
    },
    {
      name: 'update_3d_model', brief: 'Change a 3D model entry: a new scene and/or script.',
      description: 'Change a 3D model entry made from a scene (read_entry shows the current JSON): `scene` replaces it WHOLE; or build it up in steps — `add` objects, `remove` objects by name, `materials` to add or change named materials (each step shows in the room as it happens). Models brought in as files (glb, stl…) cannot be changed here — place them in a new scene with { type: "model", entry: id }.',
      parameters: O({ id: { type: 'string' }, scene: { type: 'object' }, add: { type: 'array', items: { type: 'object' }, description: 'Objects to add to the scene' }, remove: { type: 'array', items: { type: 'string' }, description: 'Names of objects to take out' }, materials: { type: 'object', description: 'Named materials to add or replace' }, views: { type: 'object', description: 'Named camera views to keep: { "hero": { "position": [x,y,z], "target": [x,y,z], "fov": 35 } }' }, look: { type: 'object', description: 'The look: environment, sun, bloom, exposure, fog, quality, ground' }, script: { type: 'string', description: 'The whole new script ("" removes it)' } }, ['id']),
      activity: () => tx('steps.changing3d', 'Changing the 3D model'),
      async run(args, turn) {
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id);
        if (!a || a.type !== 'model3d') return 'No 3D model entry with that id.';
        const now = modelOf(a);
        if (now?.kind === 'file') return 'This model is a file someone brought in; make a new one with create_3d_model instead.';
        let scene = now?.scene || null;
        if (args.scene != null) {
          const p = parseScene(args.scene);
          if (p.error) return p.error;
          scene = p.scene;
        }
        scene = stepScene(scene, args);
        const c = checkScene(scene);
        if (!c.ok) return `Not changed — fix the scene:\n- ${c.errors.join('\n- ')}`;
        const script = typeof args.script === 'string' ? args.script.slice(0, 60000) : (now?.script || '');
        appDispatchAction(patchArtifact({ id: a.id, content: sceneContent(scene, script), updatedAt: new Date().toISOString() }));
        turn?.attach?.([a.id]);
        const steps = [args.add?.length ? `added ${args.add.length}` : '', args.remove?.length ? `removed ${args.remove.length}` : '', args.materials ? 'materials' : '', args.views ? 'views' : '', args.look ? 'look' : ''].filter(Boolean).join(', ');
        return `Changed "${a.title}" (${c.objects} objects${script ? ', a script' : ''}${steps ? `; ${steps}` : ''}).`;
      },
    },
    {
      name: 'look_at_3d_model', brief: 'SEE a 3D model you made — rendered from up to 4 views — optionally next to a reference picture.',
      description: 'Render a 3D model entry from views you choose and look at it with the vision model — to check your work like a modeller: proportions, floating or intersecting parts, materials, what is missing. With compare_with (an image entry id: the photo or drawing it should look like) it says how the model differs from it, part by part. Use it after each bigger step, then fix with update_3d_model. Views (up to 4): "front" | "back" | "left" | "right" | "top" | "bottom" | "iso", "focus:<part name>" (that part fills the picture), a named view of the scene, { yaw, pitch, zoom, focus? } in degrees around the model, or { position: [x,y,z], target: [x,y,z], fov } (coordinates from inspect_3d_model). Default: front-left, back-right, top.',
      parameters: O({ id: { type: 'string' }, views: { type: 'array', items: {}, description: 'Up to 4 views (strings or objects)' }, compare_with: { type: 'string', description: 'Optional: an image entry id — the reference' }, question: { type: 'string', description: 'Optional: what to look for' } }, ['id']),
      activity: () => tx('steps.looking3d', 'Looking at the 3D model'),
      async run(args, turn) {
        const arts = appGetState().notebook?.artifacts || [];
        const a = arts.find(x => x.id === args.id);
        if (!a || a.type !== 'model3d') return 'No 3D model entry with that id.';
        const views = cleanViews(args.views);
        let uris;
        try { uris = await requestViews(a.id, views); } catch (e) { return `Could not render it: ${e?.message || e}`; }
        const images = uris.map(uri => ({ uri, mime: 'image/jpeg' }));
        let ref = null;
        if (args.compare_with) {
          ref = arts.find(x => x.id === args.compare_with);
          if (!ref || ref.type !== 'image') return `No picture entry "${args.compare_with}" to compare with (an image entry id).`;
          images.push({ uri: ref.uri, mime: ref.mime || 'image/jpeg', ...(ref.syncBlob ? { blob: ref.syncBlob } : {}) });
        }
        const said = views.map(viewLabel).join(' · ');
        const q = String(args.question || '').trim() || (ref
          ? `The first ${uris.length} pictures are renders of the 3D model "${a.title}" (views: ${said}); the LAST picture is the reference it should look like. Compare them: overall shape and proportions, parts missing or extra, colours and materials, details. Say concretely what to change first (which part, bigger / smaller / moved, by how much).`
          : `These are renders of the 3D model "${a.title}" (views: ${said}). Say what it looks like and what looks wrong or unrealistic: proportions, parts floating or cutting into each other, materials, missing details.`);
        try {
          const { describeImages } = await import('../../vision/describe');
          const r = await describeImages({ images, question: q, assistant: ctx.assistant, signal: turn?.signal, roomId: ctx.roomId || null });
          return `Rendered ${uris.length} view(s): ${said}.\n${r.text || 'The vision model said nothing.'}`;
        } catch (e) { return e?.detail || `Could not look at it: ${e?.message || e}`; }
      },
    },
    {
      name: 'inspect_3d_model', brief: 'The MAP of a 3D model: every part with its world position, size and material, the lights, the named views.',
      description: 'Map a 3D model entry as it is built (including parts its script made): the whole model\'s box, each named part (and unnamed meshes) with its centre, size, min / max corners, materials and triangles, the lights, and the named views. Use it to aim look_at_3d_model ({ position, target } or "focus:<part>"), to place new parts exactly, and to find what is floating or overlapping.',
      parameters: O({ id: { type: 'string' }, part: { type: 'string', description: 'Optional: only parts whose name contains this' } }, ['id']),
      activity: () => tx('steps.mapping3d', 'Mapping the 3D model'),
      async run(args) {
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id);
        if (!a || a.type !== 'model3d') return 'No 3D model entry with that id.';
        let map;
        try { map = await requestMap(a.id); } catch (e) { return `Could not map it: ${e?.message || e}`; }
        const f = String(args.part || '').toLowerCase();
        const parts = (map.parts || []).filter(p => !f || String(p.name || '').toLowerCase().includes(f));
        const line = (p) => `${'  '.repeat(Math.min(4, p.depth || 0))}${p.name || '(unnamed)'} · ${p.kind} · centre [${p.center}] · size [${p.size}] · min [${p.min}] max [${p.max}]${p.materials?.length ? ` · ${p.materials.join(', ')}` : ''}${p.triangles ? ` · ${p.triangles} tris` : ''}`;
        const head = [`"${a.title}" — units metres, y up.`, map.box ? `Whole model: min [${map.box.min}] max [${map.box.max}] size [${map.box.size}] centre [${map.box.center}].` : 'Empty model.',
          `Parts: ${parts.length}${map.partsTotal > (map.parts || []).length ? ` (first ${(map.parts || []).length} of ${map.partsTotal})` : ''} · triangles ${map.stats?.triangles ?? '?'}.`,
          `Lights: ${(map.lights || []).map(l => `${l.type} at [${l.position}] ×${l.intensity}`).join('; ') || 'the default studio'}.`,
          `Named views: ${(map.views || []).join(', ') || 'none (add with update_3d_model views)'} · presets: ${(map.presets || []).join(', ')}.`];
        const body = parts.slice(0, 150).map(line).join('\n');
        return `${head.join('\n')}\n${body}${parts.length > 150 ? `\n… ${parts.length - 150} more (ask with part:)` : ''}`;
      },
    },
    {
      name: 'save_from_link', brief: 'Download a video, photo or document from a direct link into the Library.',
      description: 'Download a FILE from the internet (a direct link to a video, a photo or a PDF / Word / text document) into the Library and show it on your reply. Web pages are not files — read those with read_page.',
      parameters: O({ url: { type: 'string' } }, ['url']),
      activity: () => tx('steps.downloading', 'Downloading'),
      async run(args, turn) {
        try {
          const { importFromUrl } = await import('../../documents/importFromUrl');
          const { whenFinished } = await import('../../jobs/jobs');
          const r = await importFromUrl(args.url, { roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, dispatch: appDispatchAction });
          const done = await whenFinished(r.job.id);
          const id = done?.artifactId || done?.result?.artifactId || null;
          if (done?.status && done.status !== 'done' && done.status !== 'ok') return `Could not import it: ${done.error || done.status}.`;
          if (id) turn?.attach?.([id]);
          return `Saved the ${r.kind} to the Library${id ? ` (entry ${id}) and showed it on your reply` : ''}.`;
        } catch (e) { return e?.userMessage || `Could not download it: ${e?.message || e}`; }
      },
    },
    {
      name: 'list_my_files', brief: 'The files in your own files workspace.',
      description: 'List the files in your own files workspace (path and size).',
      parameters: O({}),
      activity: () => tx('steps.lookingAtFiles', 'Looking at files'),
      async run() {
        const files = listFiles(ownWorkspaceId(ctx.assistant?.id));
        if (!files.length) return 'Your files workspace is empty (make_file creates it).';
        return files.slice(0, 200).map(f => `${f.path} · ${fmt(f.size || 0)}`).join('\n');
      },
    },
  ],
};
