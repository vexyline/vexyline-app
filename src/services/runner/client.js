/**
 * Talking to a command runner (tools/vexyline-runner/runner.py) on the
 * local network. Plain HTTP with a token header; through the proxy pool like
 * every other request (local addresses bypass it by default).
 */
import { requestJSON as llmRequestJSON } from '../llm/transport';

/**
 * The machine, not the AI provider: the shared transport names every network
 * failure "llm_network" / "llm_timeout", which made an unreachable laptop look
 * like the model failing. Runner calls translate them into what happened.
 */
function requestJSON(opts) {
  return llmRequestJSON(opts).catch((e) => {
    if (e?.name === 'AbortError') throw e;
    if (e?.message === 'llm_network' || e?.message === 'llm_timeout') {
      let host = opts.url;
      try { host = new URL(opts.url).host; } catch { /* keep the url */ }
      const timedOut = e.message === 'llm_timeout';
      const err = new Error(timedOut
        ? `No answer from the machine at ${host} within ${Math.round((opts.timeoutMs || 0) / 1000)} s. It may be off or asleep, on another network (this phone must reach it — same Wi-Fi, VPN or tunnel), or the command is still running.`
        : `Can't reach the machine at ${host}. Check that the runner is running on it and that this phone can reach it (same Wi-Fi, VPN or tunnel; the address and port in Settings → Providers).`);
      err.code = timedOut ? 'runner_timeout' : 'runner_unreachable';
      err.runner = true;
      throw err;
    }
    throw e;
  });
}

const root = (u) => String(u || '').replace(/\/+$/, '');
const H = (token) => ({ 'X-Runner-Token': token || '', 'Content-Type': 'application/json' });

export function runnerInfo({ baseUrl, token, signal }) {
  return requestJSON({ url: `${root(baseUrl)}/info`, headers: { 'X-Runner-Token': token || '' }, signal, timeoutMs: 8000 });
}

/** → { exit, stdout, stderr, ms, truncated, cwd, output: { id, streams, … } } */
/**
 * env: variables for this one command. secretNames: which of them are SECRETS
 * (the runner hides their values in the output); the rest — workflow inputs
 * like INPUT_CITY — are plain values and are shown as they are.
 */
/** A build or an install: it may run for many minutes (the runner allows it — round 38 W3). */
export const isBuildCommand = (command) => /(^|[;&|]\s*|\s)(cargo|rustup|npm\s+(ci|install|i)\b|pnpm\s+install|yarn(\s+install)?\b|pip3?\s+install|wasm-opt|wasm-bindgen|bevy-build|make\b|cmake|gradle|gradlew|go\s+build|docker\s+build|xcodebuild|flutter\s+build)/.test(String(command || ''));

export function runnerRun({ baseUrl, token, command, cwd, ws, timeout = null, env = null, secretNames = null, signal }) {
  // eslint-disable-next-line no-param-reassign
  if (timeout == null) timeout = isBuildCommand(command) ? 1800 : 60;
  return requestJSON({
    url: `${root(baseUrl)}/run`,
    method: 'POST',
    headers: { 'X-Runner-Token': token || '', 'Content-Type': 'application/json' },
    body: { command, ...(cwd ? { cwd } : {}), ...(ws ? { ws } : {}), ...(env && Object.keys(env).length ? { env } : {}), ...(secretNames ? { secret_names: secretNames } : {}), timeout },
    signal,
    timeoutMs: (timeout + 10) * 1000,
  });
}

const outputUrl = ({ baseUrl, outputId, action }) => `${root(baseUrl)}/output/${encodeURIComponent(outputId)}${action ? `/${action}` : ''}`;
export const runnerOutputMeta = ({ baseUrl, token, outputId, signal }) =>
  requestJSON({ url: outputUrl({ baseUrl, outputId }), headers: H(token), signal, timeoutMs: 15000 });
export const runnerOutputRead = ({ baseUrl, token, outputId, stream = 'stdout', from = 0, signal }) =>
  requestJSON({ url: `${outputUrl({ baseUrl, outputId, action: 'read' })}?stream=${encodeURIComponent(stream)}&from=${Math.max(0, Number(from) || 0)}`, headers: H(token), signal, timeoutMs: 15000 });
export const runnerOutputSearch = ({ baseUrl, token, outputId, stream = 'stdout', query, signal }) =>
  requestJSON({ url: `${outputUrl({ baseUrl, outputId, action: 'search' })}?stream=${encodeURIComponent(stream)}&q=${encodeURIComponent(query)}`, headers: H(token), signal, timeoutMs: 15000 });


// ── Workspace files on the machine (runner /fs/*: confined to one folder) ──
export const fsManifest = ({ baseUrl, token, ws, signal }) =>
  requestJSON({ url: `${root(baseUrl)}/fs/manifest?ws=${encodeURIComponent(ws)}`, headers: H(token), signal, timeoutMs: 30000 });
export const fsPut = ({ baseUrl, token, ws, path, b64, signal }) =>
  requestJSON({ url: `${root(baseUrl)}/fs/put`, method: 'POST', headers: H(token), body: { ws, path, b64 }, signal, timeoutMs: 60000 });
export const fsDelete = ({ baseUrl, token, ws, path, signal }) =>
  requestJSON({ url: `${root(baseUrl)}/fs/delete`, method: 'POST', headers: H(token), body: { ws, path }, signal, timeoutMs: 15000 });
export const fsGet = ({ baseUrl, token, ws, paths, signal }) =>
  requestJSON({ url: `${root(baseUrl)}/fs/get`, method: 'POST', headers: H(token), body: { ws, paths }, signal, timeoutMs: 60000 });

/** Files from the machine (under the runner folder or a workspace) → { files: { path: b64 }, errors } */
export function runnerFileGet({ baseUrl, token, paths, ws, signal }) {
  return requestJSON({
    url: `${root(baseUrl)}/file/get`, method: 'POST', headers: H(token),
    body: { paths, ...(ws ? { ws } : {}) }, signal, timeoutMs: 120000,
  });
}

/** Files to the machine (under the runner folder or home) → { written: [paths], errors } */
export function runnerFilePut({ baseUrl, token, files, signal }) {
  return requestJSON({ url: `${root(baseUrl)}/file/put`, method: 'POST', headers: H(token), body: { files }, signal, timeoutMs: 180000 });
}

// Large workspace files (a built game's .wasm): streamed one by one, never
// through JSON (round 39 G1). The runner allows up to its --max-sync-mb.
export const JSON_FILE_MAX = 4 * 1024 * 1024;
const rawUrl = (baseUrl, ws, path) => `${root(baseUrl)}/fs/raw?ws=${encodeURIComponent(ws)}&path=${encodeURIComponent(path)}`;

/** Machine → this file uri. */
export async function fsDownload({ baseUrl, token, ws, path, destUri }) {
  const L = require('expo-file-system/legacy');   // eslint-disable-line global-require
  const r = await L.downloadAsync(rawUrl(baseUrl, ws, path), destUri, { headers: { 'X-Runner-Token': token || '' } });
  if (r.status !== 200) throw new Error(`download ${path}: HTTP ${r.status}`);
  return { status: r.status, sha: r.headers?.['X-Sha-B64'] || r.headers?.['x-sha-b64'] || null };
}

/** This file uri → the machine. */
export async function fsUpload({ baseUrl, token, ws, path, uri }) {
  const L = require('expo-file-system/legacy');   // eslint-disable-line global-require
  const r = await L.uploadAsync(rawUrl(baseUrl, ws, path), uri, { httpMethod: 'PUT', uploadType: L.FileSystemUploadType?.BINARY_CONTENT ?? 0, headers: { 'X-Runner-Token': token || '', 'Content-Type': 'application/octet-stream' } });
  if (r.status !== 200) throw new Error(`upload ${path}: HTTP ${r.status}`);
  try { return JSON.parse(r.body || '{}'); } catch { return {}; }
}
