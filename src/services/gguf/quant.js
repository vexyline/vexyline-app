/**
 * What a GGUF file name says, and whether it fits this device (round 117). Pure — tested.
 */
const QUANT = /(?:^|[-_.])((?:I?Q[1-8](?:_[0-9])?(?:_[KSMLX]{1,2})*)|F16|BF16|F32|FP16|TQ[12]_0|MXFP4)(?=[-_.]|$)/i;

/** "Qwen3-4B-Q4_K_M.gguf" → "Q4_K_M"; null when the name does not say. */
export function quantOf(path) {
  const name = String(path || '').split('/').pop().replace(/\.gguf$/i, '').replace(/-0*\d+-of-0*\d+$/i, '');
  const m = QUANT.exec(name);
  return m ? m[1].toUpperCase() : null;
}

/** A multimodal projector (vision/audio part), not a model of its own. */
export const isProjector = (path) => /(^|[-_./])mmproj([-_.]|$)/i.test(String(path || '').split('/').pop());

/** "model-00002-of-00003.gguf" → { base: "model.gguf", index: 2, total: 3 }; null for a single file. */
export function splitOf(path) {
  const m = /^(.*)-0*(\d+)-of-0*(\d+)\.gguf$/i.exec(String(path || ''));
  if (!m) return null;
  return { base: `${m[1]}.gguf`, index: Number(m[2]), total: Number(m[3]) };
}

/**
 * Memory a model needs to run: the weights, plus the context's cache and llama.cpp's buffers
 * (about a fifth more, at least 300 MB). → bytes.
 */
export const needBytes = (size) => Math.round(Number(size || 0) * 1.2 + 300 * 1048576);

/**
 * Does it fit this device? `ram` in bytes (null: unknown). A phone keeps about half its memory for
 * the system and other apps; a computer about a quarter.
 * → 'fits' | 'tight' | 'too_big' | 'unknown'
 */
export function fitOf(size, ram, { phone = false } = {}) {
  if (!ram) return 'unknown';
  const usable = ram * (phone ? 0.5 : 0.75);
  const need = needBytes(size);
  if (need <= usable * 0.8) return 'fits';
  if (need <= usable) return 'tight';
  return 'too_big';
}

// From good to small: the usual best trade-off first.
const PREFER = ['Q4_K_M', 'Q4_K_S', 'Q5_K_M', 'IQ4_XS', 'Q4_0', 'Q3_K_M', 'IQ3_M', 'Q3_K_S', 'Q6_K', 'Q8_0', 'Q2_K', 'IQ2_M'];
/** The file to suggest from a repository's models for this device (null if none fits). */
export function suggest(models, ram, opts = {}) {
  const ok = (models || []).filter(m => fitOf(m.size, ram, opts) === 'fits' || (!ram && m.size));
  for (const q of PREFER) { const m = ok.find(x => x.quant === q); if (m) return m; }
  return ok[0] || null;
}

export const fmtSize = (n) => {
  const b = Number(n || 0);
  if (b >= 1073741824) return `${(b / 1073741824).toFixed(1)} GB`;
  if (b >= 1048576) return `${Math.round(b / 1048576)} MB`;
  return `${Math.max(1, Math.round(b / 1024))} KB`;
};

/** "12.3 MB/s · about 2 min left" for a download (round 130). Pure — tested. */
export function rateText(d, t) {
  const sp = Number(d?.speed || 0);
  if (!(sp > 0)) return null;
  const perSec = sp >= 1048576 ? `${(sp / 1048576).toFixed(1)} MB/s` : `${Math.max(1, Math.round(sp / 1024))} KB/s`;
  const left = d?.total > d?.done ? (d.total - d.done) / sp : 0;
  if (!left) return perSec;
  const when = left < 60 ? t('gguf.leftSec', 'under a minute left') : left < 3600 ? t('gguf.leftMin', 'about {{n}} min left', { n: Math.ceil(left / 60) }) : t('gguf.leftHour', 'about {{n}} h left', { n: (left / 3600).toFixed(1) });
  return `${perSec} · ${when}`;
}
