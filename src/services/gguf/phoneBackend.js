/**
 * GGUF on the phone (round 117): files in the app's own folder (gguf/<model>/), downloaded with
 * pause-and-resume, run by llama.cpp through llama.rn (Metal on iPhones; OpenCL on Adreno GPUs,
 * else the CPU). Nothing leaves the phone once the file is here.
 */
import * as FS from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { modelIdOf } from './store';
import { quantOf } from './quant';

const ROOT = `${FS.documentDirectory}gguf/`;
const safe = (s) => String(s).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120);
/** The folder of a model (one per model; a split model's parts together). Pure — tested. */
export const dirOf = (id) => `${ROOT}${safe(id)}/`;
const META = 'meta.json';
const running = new Map();   // id → download (createDownloadResumable)
let context = null;          // the loaded llama.rn context
let contextId = null;

async function ensureDir(d) { const i = await FS.getInfoAsync(d); if (!i.exists) await FS.makeDirectoryAsync(d, { intermediates: true }); }

async function list() {
  await ensureDir(ROOT);
  const out = [];
  for (const name of await FS.readDirectoryAsync(ROOT)) {
    try {
      const meta = JSON.parse(await FS.readAsStringAsync(`${ROOT}${name}/${META}`));
      if (meta?.complete) out.push(meta);
    } catch { /* a folder without its record: an unfinished download */ }
  }
  return out.sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
}

async function download(spec, onProgress) {
  const dir = dirOf(spec.id);
  await ensureDir(dir);
  const total = spec.parts.reduce((n, p) => n + (p.size || 0), 0);
  let before = 0;
  for (const part of spec.parts) {
    const file = `${dir}${safe(part.path.split('/').pop())}`;
    const have = await FS.getInfoAsync(file);
    if (have.exists && part.size && have.size === part.size) { before += part.size; onProgress?.({ done: before, total }); continue; }
    const dl = FS.createDownloadResumable(part.url, file, {}, (p) => onProgress?.({ done: before + (p.totalBytesWritten || 0), total }));
    running.set(spec.id, dl);
    let r;
    try { r = await dl.downloadAsync(); } finally { running.delete(spec.id); }
    if (!r) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
    if (r.status && r.status >= 400) { await FS.deleteAsync(file, { idempotent: true }); throw new Error(`HTTP ${r.status}`); }
    const got = await FS.getInfoAsync(file);
    // The phone checks the size (hashing gigabytes in JavaScript would take minutes); the desktop app
    // checks each part's SHA-256.
    if (part.size && got.size !== part.size) { await FS.deleteAsync(file, { idempotent: true }); throw new Error('the file arrived incomplete — try again'); }
    before += part.size || got.size || 0;
  }
  const meta = {
    id: spec.id, name: spec.name, repo: spec.repo, quant: spec.quant, size: total, license: spec.license || null,
    path: `${dir}${safe(spec.parts[0].path.split('/').pop())}`, addedAt: new Date().toISOString(), complete: true,
  };
  await FS.writeAsStringAsync(`${dir}${META}`, JSON.stringify(meta));
  return meta;
}

async function cancel(id) {
  const dl = running.get(id);
  if (dl) { try { await dl.cancelAsync(); } catch { /* done already */ } running.delete(id); }
}

async function remove(id) {
  if (contextId === id) await unload();
  await FS.deleteAsync(dirOf(id), { idempotent: true });
}

async function importFile() {
  // eslint-disable-next-line global-require
  const DP = require('expo-document-picker');
  const r = await DP.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: false });
  const a = r?.canceled ? null : r?.assets?.[0];
  if (!a) return null;
  if (!/\.gguf$/i.test(a.name || '')) throw Object.assign(new Error('not_gguf'), { code: 'not_gguf' });
  const id = modelIdOf('file', a.name);
  const dir = dirOf(id);
  await ensureDir(dir);
  const path = `${dir}${safe(a.name)}`;
  await FS.copyAsync({ from: a.uri, to: path });
  const info = await FS.getInfoAsync(path);
  const meta = { id, name: a.name, repo: null, quant: quantOf(a.name), size: info.size || a.size || 0, path, addedAt: new Date().toISOString(), complete: true, external: false };
  await FS.writeAsStringAsync(`${dir}${META}`, JSON.stringify(meta));
  return meta;
}

const llama = () => require('llama.rn');   // eslint-disable-line global-require

async function load(id, { ctx = 4096, gpu = 'auto' } = {}) {
  if (context && contextId === id) return context;
  await unload();
  const m = (await list()).find(x => x.id === id);
  if (!m) throw Object.assign(new Error('local_model_not_downloaded'), { code: 'not_downloaded' });
  const params = { model: m.path.replace(/^file:\/\//, ''), n_ctx: ctx, use_mlock: false };
  // The GPU by default (round 118): every layer on it — Metal on iPhones, OpenCL on Adreno phones;
  // llama.rn says when it could not (context.gpu false, reasonNoGPU). If the GPU fails to load
  // it, the CPU does — slower, but it answers.
  if (gpu === 'cpu') {
    context = await llama().initLlama({ ...params, n_gpu_layers: 0 });
  } else {
    try {
      context = await llama().initLlama({ ...params, n_gpu_layers: 99 });
    } catch (e) {
      context = await llama().initLlama({ ...params, n_gpu_layers: 0 });
      try { context.vexyFallback = String(e?.message || e); } catch { /* frozen */ }
    }
  }
  contextId = id;
  return context;
}

async function unload() {
  const c = context;
  context = null; contextId = null;
  if (c) { try { await c.release(); } catch { /* gone */ } }
}

async function info() {
  let ram = null;
  try { ram = require('expo-device').totalMemory || null; } catch { ram = null; }   // eslint-disable-line global-require
  return { ram, cpus: null, os: Platform.OS, arch: null, engine: { found: true, where: 'llama.rn' } };
}

export default { kind: 'phone', info, list, download, cancel, remove, importFile, load, unload };
