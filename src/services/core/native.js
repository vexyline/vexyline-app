/**
 * The optional native core (modules/vexyline-core → rust/vexyline-core).
 * When the module is not linked in this build, every call answers
 * { available: false } and callers use the JS port (services/core/codeIndex).
 */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { webCore } from './wasmCore';
import { parsePdf, chunkInput, parseChunks, maskInput, parseMasks, hashInput, parseHashes } from './protocols';

// Round 101: on the web the same Rust core runs as WebAssembly (wasmCore.js) — same method names.
const Native = requireOptionalNativeModule('VexylineCore') || (Platform.OS === 'web' ? webCore() : null);

export const available = !!Native;

/** { available, version?, contract? } — never throws. */
export function health() {
  if (!Native) return { available: false, code: 'native_unavailable' };
  try { return { available: true, version: Native.version?.() || null, contract: Native.contract?.() ?? null }; }
  catch (e) { return { available: false, code: 'native_error', message: String(e?.message || e) }; }
}

/** The index contract the linked core speaks, or null. */
export function nativeContract() {
  if (!Native?.contract) return null;
  try { return Native.contract(); } catch { return null; }
}

/**
 * Notebook graph layout in the Rust core (off the JS thread). Text in/out
 * (rust/vexyline-core/src/graph.rs). → Map id → { x, y } | null (not linked).
 */
export async function graphLayoutNative(input) {
  if (!Native?.graphLayout) return null;
  try {
    const out = await Native.graphLayout(input);
    if (typeof out !== 'string') return null;
    const pos = new Map();
    for (const line of out.split('\n')) {
      if (!line) continue;
      const [id, x, y] = line.split('\t');
      pos.set(id, { x: Number(x), y: Number(y) });
    }
    return pos;
  } catch { return null; }
}

/**
 * Notebook term extraction in the Rust core, batched (terms.rs).
 * inputs: [[text, keywords]] → [[{ name, confidence }]] | null (not linked).
 */
export async function proseTermsNative(inputs) {
  if (!Native?.proseTerms) return null;
  try {
    const out = await Native.proseTerms(inputs.map(([t, k]) => `${k}\u001f${t}`).join('\u001e'));
    if (typeof out !== 'string') return null;
    const entries = out.split('\u001e');
    if (entries.length !== inputs.length) return null;
    return entries.map(e => (e ? e.split('\u001d').map((x) => { const [name, c] = x.split('\u001f'); return { name, confidence: Number(c) }; }) : []));
  } catch { return null; }
}

/**
 * Line diff in the Rust core (diff.rs, Myers): → a string of ops, one per
 * line (' ' kept, '-' removed, '+' added), or null (not linked / failed).
 */
export async function lineDiffNative(before, after) {
  if (!Native?.lineDiff) return null;
  try {
    const out = await Native.lineDiff(`${before ?? ''}\u0000${after ?? ''}`);
    return typeof out === 'string' ? out : null;
  } catch { return null; }
}

/** A file:// URI → a filesystem path the core can open (null for content:// and the like). */
export function filePath(uri) {
  const u = String(uri || '');
  if (u.startsWith('/')) return u;
  if (!u.startsWith('file://')) return null;
  try { return decodeURIComponent(u.slice(7)); } catch { return u.slice(7); }
}

/**
 * PDF text in the Rust core, from the FILE (the bytes never cross into JS):
 * → { pages, letters, undecodable, pageTexts } | { error: code } | null (not linked / failed).
 */
export async function pdfTextNative(uri) {
  const path = filePath(uri);
  if (!Native?.pdfTextFile || !path) return null;
  try { return parsePdf(await Native.pdfTextFile(path)); } catch { return null; }
}

/** Passages (rag/chunk.js) in the Rust core → [{ heading, text, index }] | null. */
export async function chunkTextNative(text, maxChars, overlapChars) {
  if (!Native?.chunkText) return null;
  try { return parseChunks(await Native.chunkText(chunkInput(text, maxChars, overlapChars))); } catch { return null; }
}

/** Mask coverage and regions for many photos at once → [{ coverage, regions }] | null. */
export async function maskRegionsNative(items) {
  if (!Native?.maskRegions || !items.length) return null;
  try { return parseMasks(await Native.maskRegions(maskInput(items)), items.length); } catch { return null; }
}

/** Sync fingerprints (SHA-256 of each file's base64) read natively → { path: sha } | null. */
export async function hashFilesNative(rootUri, paths) {
  const root = filePath(rootUri);
  if (!Native?.hashFiles || !root || !paths.length) return null;
  try { return parseHashes(await Native.hashFiles(hashInput(root.replace(/\/+$/, ''), paths))); } catch { return null; }
}

/** Why the native core is (not) in use — for Diagnostics. */
export function nativeStatus() {
  if (!Native) return { engine: 'js', reason: 'module_missing' };
  if (!Native.contract?.()) return { engine: 'js', reason: 'library_not_built', detail: Native.loadError?.() || null };
  return { engine: 'native', version: Native.version?.() || null };
}

/** One file → the parsed index (contract 2), or { available: false }. */
export async function indexSource({ path, source }) {
  if (!Native?.indexSource) return { available: false, path, symbols: [], code: 'native_unavailable' };
  try {
    const json = await Native.indexSource(String(path || ''), String(source || ''));
    return typeof json === 'string' ? JSON.parse(json) : json;
  } catch (error) {
    return { available: true, path, symbols: [], error: { code: error?.code || 'native_index_failed', message: String(error?.message || error) } };
  }
}
