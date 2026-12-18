/**
 * PROJECTS ON A HOST (round 64 — the phone side of round 63's host feature).
 *
 * A project = a workspace of a server's Library run as containers on the host (its docker
 * compose file, or one service), with an address `<slug>.<apps domain>` and your own domains.
 * Variables are the project's .env — values go sealed to the host and never come back.
 *
 *   hostOfServer(state, serverId)        the linked host a server lives on
 *   list(instanceId)                      { enabled, included, compute (pool/used/left, Cloud only), appsDomain, projects }
 *   create(instanceId, { server, entry, name? })
 *   deploy / stop / remove / logs(instanceId, id)
 *   setVars(instanceId, id, { NAME: value | null })
 *   addDomain / verifyDomain / removeDomain(instanceId, id, domain)
 *   updateFromZip(instanceId, serverId, entryId, uri)   a newer .zip of the same project → { diff }
 *   addressOf(project)                    the https address it answers on, or null
 *   asWebApp(project)                     a Library App entry that opens the project's address
 *   stateWords(project, t)                its state for people
 */
import { connectionOf } from './instances';
import { generateLocalId } from '../../utils/guestId';
import { postFile } from './blobs';

const req = (instanceId, t, d = {}) => {
  const c = connectionOf(instanceId);
  if (!c) return Promise.reject(Object.assign(new Error('not connected'), { code: 'network' }));
  return c.request(t, d);
};

export function hostOfServer(state, serverId) {
  return (state?.contacts?.servers || []).find(s => s.id === serverId)?.instanceId || null;
}

/** Projects from your own Library (round 94): kept on the host with this server id. */
export const PERSONAL = 'personal';

/**
 * Where an entry runs as a project (round 94): a server's entry on that server's host; one of your
 * own on the host your Library syncs with (its files are there). → { instanceId, server } or null.
 */
export function projectHome(state, a) {
  if (!a) return null;
  if (a.serverId) { const instanceId = hostOfServer(state, a.serverId); return instanceId ? { instanceId, server: a.serverId } : null; }
  if (a.previewing || a.publishedFrom || a.sharedFrom) return null;
  const list = state?.instances?.list || [];
  const h = list.find(i => i.notebookSync && i.mode === 'hosted') || list.find(i => i.notebookSync);
  return h ? { instanceId: h.id, server: PERSONAL } : null;
}

/** Your projects — or (round 138) with `server`, that server's: the other members' read-only. */
export const list = (instanceId, server = null) => req(instanceId, 'project.list', server && server !== 'personal' ? { server } : {});

/**
 * Round 138 ("after deleting a project the list didn't update and kept saying it is running"): the
 * project sheet opens over the lists, so they are not told by a focus — they listen here instead.
 */
const changeSubs = new Set();
export function onProjectsChanged(fn) { changeSubs.add(fn); return () => changeSubs.delete(fn); }
export function projectsChanged(instanceId) { changeSubs.forEach((f) => { try { f(instanceId); } catch { /* the list's own */ } }); }
export const create = (instanceId, { server, entry, name }) => req(instanceId, 'project.create', { server, entry, ...(name ? { name } : {}) }).then(r => r.project);
export const setProject = (instanceId, id, patch) => req(instanceId, 'project.set', { id, ...patch }).then(r => r.project);
export const deploy = (instanceId, id) => req(instanceId, 'project.deploy', { id }).then(r => r.project);
export const stop = (instanceId, id) => req(instanceId, 'project.stop', { id }).then(r => r.project);
/** Round 137: a deploy going on, stopped (it never stays "Starting…" with nothing to do). */
export const cancelDeploy = (instanceId, id) => req(instanceId, 'project.cancel', { id }).then(r => r.project);

/** "Building and starting its containers · 2 min" — what a deploy is doing now. Pure — tested. */
export function deployLine(p, t) {
  if (p?.state !== 'deploying') return null;
  const secs = Number(p.deployingSecs);
  const took = Number.isFinite(secs) ? (secs < 60 ? t('projects.secs', '{{n}} s', { n: secs }) : t('projects.mins', '{{n}} min', { n: Math.floor(secs / 60) })) : null;
  return [deployStep(p.step, t), took].filter(Boolean).join(' · ') || null;
}
/** The host's step names, in the app's words (literal calls, so every language gets them). */
function deployStep(step, t) {
  const s = String(step || '');
  if (s.startsWith('Getting ready')) return t('projects.step.ready', 'Getting ready');
  if (s.startsWith('Copying')) return t('projects.step.copy', 'Copying its files');
  if (s.startsWith('Reading')) return t('projects.step.read', 'Reading its docker-compose file');
  if (s.startsWith('Building')) return t('projects.step.build', 'Building and starting its containers (the first time takes a few minutes)');
  if (s.startsWith('Finding')) return t('projects.step.port', 'Finding its address');
  if (s.startsWith('Starting its machine')) return t('projects.step.machine', 'Starting its machine');
  if (s.startsWith('Starting it')) return t('projects.step.start', 'Starting it');
  if (s.startsWith('Waiting')) return t('projects.step.wait', 'Waiting for it to answer');
  return s || null;
}
export const remove = (instanceId, id) => req(instanceId, 'project.delete', { id });
export const logs = (instanceId, id) => req(instanceId, 'project.logs', { id });
export const setVars = (instanceId, id, vars) => req(instanceId, 'project.env.set', { id, vars });
export const addDomain = (instanceId, id, domain) => req(instanceId, 'project.domain.add', { id, domain });
export const verifyDomain = (instanceId, id, domain) => req(instanceId, 'project.domain.verify', { id, domain });
export const removeDomain = (instanceId, id, domain) => req(instanceId, 'project.domain.remove', { id, domain });

/** A newer .zip of a project in a server's Library: the host unpacks it over the entry (round 63). */
/**
 * A project's DATA (round 95): its volumes — kept across deploys and updates; downloaded as one
 * .tar.gz (a folder per volume) and brought into this project or another (each folder replaces the
 * volume of that name).
 */
export const dataInfo = (instanceId, id) => req(instanceId, 'project.data', { id });
export async function downloadData(instanceId, id, name) {
  const { File, Paths } = require('expo-file-system');   // eslint-disable-line global-require
  const { accessToken, instanceUrl } = require('./instances');   // eslint-disable-line global-require
  const L = require('expo-file-system/legacy');   // eslint-disable-line global-require
  const f = new File(Paths.cache, `${String(name || id).replace(/[^\w.-]+/g, '-').slice(0, 60) || 'project'}-data.tar.gz`);
  try { if (f.exists) f.delete(); } catch { /* replaced */ }
  const token = await accessToken(instanceId);
  const r = await L.downloadAsync(`${instanceUrl(instanceId)}/v1/projects/${encodeURIComponent(id)}/data`, f.uri, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status !== 200) {
    let body = null;
    try { body = JSON.parse(f.textSync()); } catch { body = null; }
    try { f.delete(); } catch { /* */ }
    const { ServerError } = require('./protocol');   // eslint-disable-line global-require
    throw ServerError.from(body?.code ? body : { code: 'internal', message: `HTTP ${r.status}` }, r.status);
  }
  return f.uri;
}
export const importData = (instanceId, id, uri) => postFile(instanceId, `/v1/projects/${encodeURIComponent(id)}/data`, uri, 'application/gzip');

/**
 * A pasted .env (or its file) → its variables (round 95, asked for: "edit or add env vars by pasting a
 * list, or copying from a file directly"). `NAME=value` per line; `export ` before it, blank lines and
 * `#` comments are skipped; quoted values keep what is inside ("…" understands \n); an unquoted value
 * ends at ` #`. Pure — tested. → { vars: { NAME: value }, skipped: [line numbers] }
 */
export function parseEnv(text) {
  const vars = {};
  const skipped = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m || !varNameOk(m[1])) { skipped.push(i + 1); continue; }
    let v = m[2];
    const q = v[0];
    if (q === '"' || q === "'") {
      // The closing quote (not one written \" inside "…"); a quoted value may go on over lines.
      const close = (from) => { for (let k = from; k < v.length; k += 1) { if (q === '"' && v[k] === '\\') { k += 1; continue; } if (v[k] === q) return k; } return -1; };
      let end = close(1);
      while (end < 0 && i + 1 < lines.length) { i += 1; v += `\n${lines[i]}`; end = close(1); }
      v = end < 0 ? v.slice(1) : v.slice(1, end);
      if (q === '"') v = v.replace(/\\(n|"|\\)/g, (_, ch) => (ch === 'n' ? '\n' : ch));
    } else {
      v = v.replace(/\s+#.*$/, '').trim();
    }
    vars[m[1]] = v;
  }
  return { vars, skipped };
}

export const updateFromZip = (instanceId, serverId, entryId, uri) =>
  postFile(instanceId, `/v1/servers/${encodeURIComponent(serverId)}/workspaces/import?entry=${encodeURIComponent(entryId)}`, uri, 'application/zip');

/** "3 changed · 1 added · 0 removed" — what a newer .zip did. Pure — tested. */
export function diffWords(diff, t) {
  const n = (k) => (Array.isArray(diff?.[k]) ? diff[k].length : 0);
  return t('projects.zipDiff', '{{changed}} changed · {{added}} added · {{removed}} removed', { changed: n('changed'), added: n('added'), removed: n('removed') });
}

/** Where it answers: its own verified domain first, else the host's address for it. Pure — tested. */
export function addressOf(p) {
  const own = (p?.domains || []).find(d => d.verified);
  if (own) return `https://${own.domain}`;
  return p?.url || null;
}

/** A Library App entry that opens the project in Vexyline (no bridge: it is a site). Pure — tested. */
export function asWebApp(p, { now = new Date().toISOString() } = {}) {
  const url = addressOf(p);
  if (!url) return null;
  return { id: generateLocalId(), type: 'app', title: p.name, url, projectId: p.id, createdAt: now, updatedAt: now };
}

/** A NAME for a variable: letters, digits and _, not starting with a digit. Pure — tested. */
/** An address name (the host checks again, and also refuses names it keeps): 3–40 of a–z, 0–9, single dashes. */
export function handleProblem(h) {
  const v = String(h || '').trim().toLowerCase();
  if (v.length < 3 || v.length > 40) return 'length';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) return 'chars';
  return null;
}
export const varNameOk = (n) => /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(String(n || ''));

export function stateWords(p, t) {
  switch (p?.state) {
    case 'running': return t('projects.state.running', 'Running');
    case 'deploying': return t('projects.state.deploying', 'Starting…');
    case 'failed': return t('projects.state.failed', 'Failed');
    case 'stopped': return t('projects.state.stopped', 'Stopped');
    default: return t('projects.state.new', 'Not started yet');
  }
}

/**
 * Where a project may run (round 116 — "make hosting available only through the machine"): your Cloud
 * machines; containers of its own only when it is already there (it ran, it has no machine). Pure — tested.
 */
export function whereChoices(machines, p, ownLabel) {
  const own = !p?.machine && !!p?.deployedAt;
  return [...(own ? [{ id: null, name: ownLabel }] : []), ...(machines || [])];
}
