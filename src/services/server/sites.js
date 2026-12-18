/**
 * PUT ONLINE (round 81) — an app, or a website project, served as it is (its files, no containers)
 * at `<name>.<apps domain>` by a linked host (Vexyline Cloud first). The host's side is sites.rs.
 *
 *   siteHosts(state, artifact)            where it can go: the server's host for a server's entry,
 *                                         else every linked host (Cloud first)
 *   list(instanceId)                      { enabled, appsDomain, limits, sites }
 *   siteOf(listResult, artifact)          this entry's site, if it is online
 *   putOnline(instanceId, artifact, { slug, onStep })   files up, then `site.put` → the site
 *   takeOffline(instanceId, id)
 *   siteRoot(paths) / siteFiles(paths)    which folder is the site (pure — tested)
 *
 * What goes: an app's page (its HTML) as index.html; a project's files from the folder that has
 * the index.html (the project itself, or its dist/, build/, out/, public/ …). Never its secrets
 * (.env, keys), dependencies or version control.
 */
import { connectionOf } from './instances';
import { uploadFile } from './blobs';
import { hostOfServer } from './projects';

const req = (instanceId, t, d = {}) => {
  const c = connectionOf(instanceId);
  if (!c) return Promise.reject(Object.assign(new Error('not connected'), { code: 'network' }));
  return c.request(t, d);
};

export const list = (instanceId) => req(instanceId, 'site.list');
export const takeOffline = (instanceId, id) => req(instanceId, 'site.delete', { id });

/** An imported web page (a document kept from an .html file). */
const isHtmlDoc = (a) => a?.type === 'document' && !!a.fileUri && (/\.html?$/i.test(a.fileName || '') || a.format === 'html' || a.mime === 'text/html');

/** Can this entry be put online? An app (a page or files), an imported .html page, or a project. */
export const canPutOnline = (a) => !!a && ((a.type === 'app' && (typeof a.content === 'string' || !!a.workspaceId) && !a.url)
  || (a.type === 'workspace' && !!a.workspaceId) || isHtmlDoc(a));
/** Round 91: can it really — files only ('page', 'html', 'static', 'bevy', 'app'). */
export const FILE_WAYS = new Set(['page', 'html', 'static', 'bevy', 'app']);

/** The hosts it can go to: a server's entry → its host; yours → every linked host, Cloud first. */
export function siteHosts(state, a) {
  const list = state?.instances?.list || [];
  if (a?.serverId) {
    const id = hostOfServer(state, a.serverId);
    return list.filter(i => i.id === id);
  }
  return [...list].sort((x, y) => (y.mode === 'hosted') - (x.mode === 'hosted'));
}

/** This entry's site in a `site.list` answer. */
export const siteOf = (res, a) => (res?.sites || []).find(s => s.entry === a?.id) || null;

const SECRET = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.(pem|key)|id_rsa|id_ed25519)$/i;
const SKIP = /(^|\/)(node_modules|\.git|\.vexyline|__pycache__|\.venv|venv|target|\.next|\.expo|\.cache)(\/|$)/;
const ROOTS = ['', 'dist/', 'build/', 'out/', 'public/', 'www/', 'site/', 'web/'];

/** The folder that is the site: the one with index.html (the project's own first). Pure — tested. */
export function siteRoot(paths) {
  const set = new Set(paths);
  for (const r of ROOTS) if (set.has(`${r}index.html`)) return r;
  const any = paths.filter(p => /(^|\/)index\.html$/i.test(p) && !SKIP.test(p)).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))[0];
  return any ? any.slice(0, any.length - 'index.html'.length) : null;
}

/** The files of the site, as they will be served (relative to its folder). Pure — tested. */
export function siteFiles(paths, root = siteRoot(paths)) {
  if (root == null) return [];
  return paths
    .filter(p => p.startsWith(root) && !SKIP.test(p))
    .map(p => ({ from: p, path: p.slice(root.length) }))
    .filter(f => f.path && !SECRET.test(f.path) && !(f.path.startsWith('.') && !f.path.startsWith('.well-known/')));
}

const MIME = { html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', wasm: 'application/wasm', woff: 'font/woff', woff2: 'font/woff2', txt: 'text/plain', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', glb: 'model/gltf-binary' };
const mimeOf = (p) => MIME[String(p).split('.').pop().toLowerCase()] || 'application/octet-stream';

/** Every file of a workspace, dist/ and build/ included (the project list leaves them out). */
function walk(wsId) {
  // eslint-disable-next-line global-require
  const { Directory } = require('expo-file-system');
  // eslint-disable-next-line global-require
  const { workspaceDir } = require('../workspace/storage');
  const out = [];
  const go = (dir, prefix, depth) => {
    if (depth > 12 || out.length > 4000) return;
    let entries = [];
    try { entries = dir.list(); } catch { return; }
    for (const e of entries) {
      const name = e.name || e.uri.split('/').filter(Boolean).pop();
      const rel = prefix ? `${prefix}/${name}` : name;
      if (SKIP.test(rel)) continue;
      if (e instanceof Directory) go(e, rel, depth + 1);
      else out.push({ path: rel, uri: e.uri });
    }
  };
  go(workspaceDir(wsId), '', 0);
  return out;
}

/** The app's page as a file to upload (named by its content: a new version is a new file). */
function pageFile(html) {
  // eslint-disable-next-line global-require
  const { File, Directory, Paths } = require('expo-file-system');
  let h = 0;
  for (let i = 0; i < html.length; i++) h = (h * 31 + html.charCodeAt(i)) | 0;
  const dir = new Directory(Paths.cache, 'site-pages');
  if (!dir.exists) dir.create();
  const f = new File(dir, `page-${(h >>> 0).toString(36)}-${html.length}.html`);
  if (!f.exists) { f.create(); f.write(html); }
  return f.uri;
}

/** A page made in Vexyline is a fragment at times: a whole document around it. Pure — tested. */
export function asDocument(html, title = '') {
  const s = String(html || '');
  if (/<html[\s>]/i.test(s) || /<!doctype/i.test(s)) return s;
  const safe = String(title).replace(/[<>&"]/g, '');
  return `<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${safe}</title></head><body>\n${s}\n</body></html>`;
}

/**
 * HOW it goes online (round 91 — "Go online still doesn't detect how to put it online"). Pure — tested.
 *   'page'        an app that is one page
 *   'html'        an imported .html page
 *   'static'      a project with an index.html (itself, or its dist / build …)
 *   'bevy'        a Bevy game, built: its page and game/ go as a static site
 *   'bevyUnbuilt' a Bevy game not built yet (game/ missing) — build it first
 *   'app'         an app made of modules (app.json, engine web): its page is made and goes with its files
 *   'containers'  a project with a docker compose file / Dockerfile — run with containers
 *   null          nothing that can go online
 * `paths`: the project's files; `manifest`: its app.json.
 */
export function onlineWay(a, paths = [], manifest = null) {
  if (!a) return null;
  if (a.type === 'app' && !a.workspaceId) return typeof a.content === 'string' && a.content.trim() ? 'page' : null;
  if (isHtmlDoc(a)) return 'html';
  if (!a.workspaceId || (a.type !== 'app' && a.type !== 'workspace')) return null;
  const set = new Set(paths);
  const engine = manifest?.engine || a.engine || null;
  if (engine === 'bevy') {
    const game = String(manifest?.game || 'game/game.js').replace(/^\.?\//, '');
    return set.has(game) ? 'bevy' : 'bevyUnbuilt';
  }
  if (paths.some(p => /(^|\/)(docker-compose|compose)\.ya?ml$/i.test(p) || /^Dockerfile$/i.test(p))) return 'containers';
  if (siteRoot(paths) != null) return 'static';
  if (a.type === 'app' && engine !== 'canvas' && set.has('app.json')) return 'app';
  return null;
}

/** This entry's way, reading its project here. */
export function wayHere(a) {
  if (!a?.workspaceId) return onlineWay(a);
  let paths = [];
  let manifest = null;
  try { paths = walk(a.workspaceId).map(f => f.path); } catch { /* none */ }
  if (paths.includes('app.json')) {
    try {
      // eslint-disable-next-line global-require
      const { File } = require('expo-file-system');
      // eslint-disable-next-line global-require
      const { workspaceDir } = require('../workspace/storage');
      manifest = JSON.parse(new File(workspaceDir(a.workspaceId), 'app.json').textSync());
    } catch { manifest = null; }
  }
  return onlineWay(a, paths, manifest);
}

/** The files to send: [{ path, uri }]. */
export async function filesOf(a, way = wayHere(a)) {
  if (way === 'page') return [{ path: 'index.html', uri: pageFile(asDocument(a.content, a.title)) }];
  if (way === 'html') return [{ path: 'index.html', uri: a.fileUri }];
  const all = walk(a.workspaceId);
  const byPath = new Map(all.map(f => [f.path, f.uri]));
  if (way === 'bevy' || way === 'app') {
    // eslint-disable-next-line global-require
    const { readAppFiles } = require('../apps/appPage');
    // eslint-disable-next-line global-require
    const { buildAppHtml } = require('../apps/buildApp');
    // eslint-disable-next-line global-require
    const { bevyShell } = require('../apps/bevy');
    const built = buildAppHtml(await readAppFiles(a.workspaceId));
    const html = way === 'bevy'
      ? bevyShell({ title: a.title || 'Game', ...(built.bevy || {}), base: '.', color: built.color || '#000000' })
      : asDocument(built.html, a.title);
    // The page, and what it loads: the game (game/), its assets, the project's images and sounds.
    const extra = all.filter(f => !SKIP.test(f.path) && !SECRET.test(f.path) && f.path !== 'index.html'
      && (way === 'bevy' ? /^(game|assets)\//.test(f.path) : /^(assets|public|images|img|media|sounds)\//.test(f.path)));
    return [{ path: 'index.html', uri: pageFile(html) }, ...extra.map(f => ({ path: f.path, uri: f.uri }))];
  }
  return siteFiles(all.map(f => f.path)).map(f => ({ path: f.path, uri: byPath.get(f.from) }));
}

/** Upload the files, then put the site online (or update it). → the site. */
export async function putOnline(instanceId, a, { slug = null, onStep = () => {} } = {}) {
  const files = await filesOf(a);
  if (!files.some(f => f.path === 'index.html')) throw Object.assign(new Error('no index.html'), { key: 'server.site.noIndex', code: 'invalid' });
  const sent = [];
  let i = 0;
  for (const f of files) {
    i += 1;
    onStep({ done: i - 1, total: files.length });
    const blob = await uploadFile(instanceId, f.uri, mimeOf(f.path));
    sent.push({ path: f.path, hash: blob.hash });
  }
  onStep({ done: files.length, total: files.length });
  const r = await req(instanceId, 'site.put', {
    entry: a.id, name: a.title || 'site', files: sent,
    ...(a.serverId ? { server: a.serverId } : {}), ...(slug ? { slug } : {}),
  });
  return r.site;
}

/** "12 files · 340 KB". */
export function sizeWords(site, t) {
  const kb = Math.max(1, Math.round((site?.size || 0) / 1024));
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
  const n = site?.files || 0;
  return n === 1 ? t('site.oneFile', '1 file · {{size}}', { size }) : t('site.files', '{{n}} files · {{size}}', { n, size });
}
