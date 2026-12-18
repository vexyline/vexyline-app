/**
 * An App entry's page as ONE html document: the entry's own HTML, or built
 * from its workspace's modules (buildApp). Used by the App screen and by
 * Share / Download (a modular app leaves as one .html that runs anywhere).
 */
import { buildAppHtml } from './buildApp';
import { bevyShell, bevyBuildStatus } from './bevy';
import { Platform } from 'react-native';
import { t as tx } from '../../i18n';
import { listFiles, readFile, writeFile, workspaceDir } from '../workspace/storage';

const SOURCE = /\.(m?js|css|html|json|svg|rs|toml)$/i;   // .rs/.toml: a Bevy game's checks

/** The project's text files (js/css/html/json, ≤ 400 KB each). */
export async function readAppFiles(workspaceId) {
  const files = {};
  for (const f of listFiles(workspaceId)) {
    if (!SOURCE.test(f.path) || f.size > 400000) continue;
    const t = await readFile(workspaceId, f.path);
    if (t != null) files[f.path] = t;
  }
  return files;
}

/**
 * A Bevy game's game.js and .wasm from the project (the web's files: memory, else IndexedDB).
 * → { game: string, wasm: ArrayBuffer } or { missing: path }.
 */
export async function bevyFilesOf(dir, paths, FileImpl = null) {
  const File = FileImpl || require('expo-file-system').File;   // eslint-disable-line global-require
  const out = {};
  for (const [k, p] of [['game', paths.game], ['wasm', paths.wasm]]) {
    try {
      const f = new File(dir, p);
      const bytes = await f.bytes();
      if (!bytes?.length) return { missing: p };
      out[k] = k === 'game' ? new TextDecoder().decode(bytes) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    } catch { return { missing: p }; }
  }
  return out;
}

/** → { html, problems } */
export async function appPage(artifact) {
  if (!artifact?.workspaceId) return { html: String(artifact?.content || ''), problems: [] };
  const files = await readAppFiles(artifact.workspaceId);
  const built = buildAppHtml(files);
  // A Bevy game opens from its project folder (file://): the page next to
  // its .wasm, which is checked to be there (built on a computer or the host).
  if (built.engine === 'bevy') {
    const { File } = require('expo-file-system');   // eslint-disable-line global-require
    const dir = workspaceDir(artifact.workspaceId);
    const problems = [...(built.problems || [])];
    const has = {};
    for (const [k, p] of [['game', built.bevy.game], ['wasm', built.bevy.wasm]]) {
      try { has[k] = new File(dir, p).exists; } catch { has[k] = false; }
    }
    // Never built / too large to sync / still syncing — each says what to do (round 38 W3).
    const why = bevyBuildStatus(files['game/BUILD.json'] || null, has);
    if (why) problems.push(why.text);
    // The page in the app's language.
    // The web (round 88: "built but never loads"): the page from a project address was an iframe the
    // site's cross-origin isolation refused, and it had no app bridge. It runs as any app's page and
    // reads the game's files by their own addresses.
    const web = Platform.OS === 'web';
    const html = bevyShell({
      title: artifact.title || 'Game', game: built.bevy.game, wasm: built.bevy.wasm, color: built.color || '#000000',
      ...(web ? { fromParent: true } : {}),
      texts: {
        loading: tx('notebook.app.bevy.loading', 'Loading the game…'),
        starting: tx('notebook.app.bevy.starting', 'Starting…'),
        noWebgl: tx('notebook.app.bevy.noWebgl', 'This device\'s web view has no WebGL2 — Bevy needs it.'),
        notBuilt: tx('notebook.app.bevy.notBuilt', 'not found — build the game first (bevy-build writes game/)'),
      },
    });
    const uri = writeFile(artifact.workspaceId, '.vexyline/bevy.html', html);
    // The web: the game's two files, read here and handed to the page when it asks (AppView).
    const gameFiles = web ? () => bevyFilesOf(dir, built.bevy) : null;
    return { ...built, html, problems, uri, gameFiles, icon: files['icon.svg'] || null };
  }
  // The app's own icon, when the project has one.
  return { ...built, icon: files['icon.svg'] || null };
}

/**
 * The app as ONE page that runs in any browser (export / share as .html).
 * A drawn (canvas) app also carries the web host (packages/vexy-canvas
 * webHost.js): without it the page was blank — its logic sent its scenes to
 * a phone that was not there.
 */
export async function standalonePage(artifact) {
  const r = await appPage(artifact);
  if (r.engine !== 'canvas') return r;
  // eslint-disable-next-line global-require
  const { CANVAS_WEB_HOST_JS } = require('../../generated/canvasWebHost');
  const tag = `<script>${CANVAS_WEB_HOST_JS.replace(/<\/script/gi, '<\\/script')}</script>`;
  const html = /<head[^>]*>/i.test(r.html) ? r.html.replace(/<head[^>]*>/i, m => `${m}\n${tag}`) : `${tag}\n${r.html}`;
  return { ...r, html };
}
