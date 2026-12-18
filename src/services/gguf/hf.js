/**
 * GGUF MODELS FROM HUGGING FACE (round 117 — "I like gguf support with llama.cpp locally on phones and
 * desktop"). Search, a repository's .gguf files, its licence — read from Hugging Face's public API
 * (no account; gated models are marked and not offered). Downloads go through the platform's
 * backend (desktop: Rust; phone: the file system), from the address made here, never one typed in.
 * Pure given `fetchImpl` — tested.
 */
import { quantOf, isProjector, splitOf } from './quant';

export const HF = 'https://huggingface.co';
const REPO = /^[A-Za-z0-9][\w.-]{0,95}\/[A-Za-z0-9][\w.-]{0,95}$/;
export const repoOk = (r) => REPO.test(String(r || '')) && !String(r).includes('..');
export const fileOk = (p) => /\.gguf$/i.test(String(p || '')) && !String(p).split('/').some(s => s === '..' || s === '.' || !s) && !/[\\?#\0]/.test(String(p));

/** The file's download address — the only kind the backends accept. */
export function fileUrl(repo, path) {
  if (!repoOk(repo) || !fileOk(path)) throw Object.assign(new Error('bad_model_file'), { code: 'bad_model_file' });
  return `${HF}/${repo}/resolve/main/${String(path).split('/').map(encodeURIComponent).join('/')}?download=true`;
}

async function getJson(url, fetchImpl, signal) {
  const r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal });
  if (!r.ok) throw Object.assign(new Error(`hf_http_${r.status}`), { code: 'hf_http', status: r.status });
  return r.json();
}

/** Search GGUF repositories, most downloaded first. → [{ repo, downloads, likes, task, updated, gated }] */
export async function searchModels(q, { fetchImpl = globalThis.fetch, signal, limit = 30 } = {}) {
  const params = new URLSearchParams({ filter: 'gguf', sort: 'downloads', direction: '-1', limit: String(limit) });
  if (String(q || '').trim()) params.set('search', String(q).trim().slice(0, 80));
  const list = await getJson(`${HF}/api/models?${params}`, fetchImpl, signal);
  return (Array.isArray(list) ? list : []).filter(m => repoOk(m.id || m.modelId)).map(m => ({
    repo: m.id || m.modelId, downloads: m.downloads || 0, likes: m.likes || 0,
    task: m.pipeline_tag || null, updated: m.lastModified || m.createdAt || null, gated: !!m.gated,
  }));
}

/**
 * A repository's .gguf models: one entry per model (a split model's parts together), with its
 * quantization, size and the SHA-256 of each part (Hugging Face's LFS id) — the download is checked
 * against it. Multimodal projectors (mmproj) are listed apart.
 */
export function ggufFilesFrom(tree) {
  const files = (Array.isArray(tree) ? tree : []).filter(f => f.type === 'file' && fileOk(f.path));
  const groups = new Map();
  const projectors = [];
  for (const f of files) {
    const part = { path: f.path, size: Number(f.lfs?.size ?? f.size ?? 0), sha256: /^[0-9a-f]{64}$/.test(f.lfs?.oid || '') ? f.lfs.oid : null };
    if (isProjector(f.path)) { projectors.push(part); continue; }
    const s = splitOf(f.path);
    const key = s ? s.base : f.path;
    if (!groups.has(key)) groups.set(key, { path: s ? null : f.path, parts: [], total: s ? s.total : 1 });
    const g = groups.get(key);
    g.parts.push({ ...part, index: s ? s.index : 1 });
    if (!s) g.path = f.path;
  }
  const models = [];
  for (const [key, g] of groups) {
    if (g.parts.length !== g.total) continue;   // a split model with parts missing: not offered
    g.parts.sort((a, b) => a.index - b.index);
    const first = g.parts[0].path;
    models.push({
      path: first, name: key.split('/').pop(), quant: quantOf(first),
      size: g.parts.reduce((n, p) => n + p.size, 0), parts: g.parts.map(({ path, size, sha256 }) => ({ path, size, sha256 })),
    });
  }
  models.sort((a, b) => a.size - b.size);
  return { models, projectors };
}

export async function repoFiles(repo, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (!repoOk(repo)) throw Object.assign(new Error('bad_model_file'), { code: 'bad_model_file' });
  const [tree, info] = await Promise.all([
    getJson(`${HF}/api/models/${repo}/tree/main?recursive=true`, fetchImpl, signal),
    getJson(`${HF}/api/models/${repo}`, fetchImpl, signal).catch(() => ({})),
  ]);
  return { ...ggufFilesFrom(tree), license: licenseOf(info), gated: !!info?.gated, task: info?.pipeline_tag || null };
}

/** The licence a repository states (its card, else a "license:" tag). Pure — tested. */
export function licenseOf(info) {
  const card = info?.cardData?.license || info?.cardData?.license_name;
  if (card) return String(Array.isArray(card) ? card[0] : card);
  const tag = (info?.tags || []).find(t => String(t).startsWith('license:'));
  return tag ? String(tag).slice(8) : null;
}
