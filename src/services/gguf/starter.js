/**
 * START HERE (round 129): one tap from nothing to a model that answers on this device. The size that fits
 * its memory, from llama.cpp's own GGUF builds of Qwen3 (Apache-2.0, any use; good at tools, which the
 * assistants need, and at many languages) — the file chosen by the same "Best here" rule as a repository
 * page, downloaded as any other (each part checked), then put in use. On the desktop app, llama.cpp
 * itself comes first if this computer has none (store.ensureEngine).
 */
import { repoFiles } from './hf';
import { suggest } from './quant';
import { downloadSpec, downloadGguf, installedGguf, modelIdOf } from './store';

const GB = 1024 ** 3;
// [repo, name, about this much to download, the least memory it is offered for (computer, phone)]
export const STARTERS = [
  { repo: 'ggml-org/Qwen3-0.6B-GGUF', name: 'Qwen3 0.6B', about: 0.6 * GB, computer: 0, phone: 0 },
  { repo: 'ggml-org/Qwen3-1.7B-GGUF', name: 'Qwen3 1.7B', about: 1.1 * GB, computer: 3 * GB, phone: 4 * GB },
  { repo: 'ggml-org/Qwen3-4B-GGUF', name: 'Qwen3 4B', about: 2.5 * GB, computer: 6 * GB, phone: 8 * GB },
  { repo: 'ggml-org/Qwen3-8B-GGUF', name: 'Qwen3 8B', about: 5 * GB, computer: 12 * GB, phone: Infinity },
];

/** The starter for this device: the biggest its memory runs well (unknown memory: 1.7B). Pure — tested. */
export function starterFor(ram, { phone = false } = {}) {
  if (!ram) return STARTERS[1];
  const key = phone ? 'phone' : 'computer';
  return [...STARTERS].reverse().find(s => ram >= s[key]) || STARTERS[0];
}

/** The model of a starter already on this device (any of its files). */
export const starterInstalled = (starter, installed = []) => installed.find(m => String(m.id).startsWith(`${starter.repo}/`)) || null;

/**
 * Get it: its files listed, the one that fits chosen, downloaded. → the installed model.
 * `onStage('choosing' | 'downloading')` says where it is.
 */
export async function getStarter(starter, ram, { phone = false, onStage } = {}) {
  onStage?.('choosing');
  const data = await repoFiles(starter.repo);
  const best = suggest(data.models, ram, { phone });
  if (!best) throw Object.assign(new Error(`No file of ${starter.name} fits this device`), { code: 'no_fit' });
  const have = installedGguf(modelIdOf(starter.repo, best.path));
  if (have) return have;
  onStage?.('downloading');
  return downloadGguf(downloadSpec(starter.repo, best, data.license));
}
