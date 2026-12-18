/**
 * Every on-device engine the app knows about, keyed by kind. Pure data: no
 * executorch import, so presentational code can read it.
 *
 * Lookups take a kind as well as an id. Ids are only unique within a kind,
 * and a voice and a model sharing an id should not resolve to each other.
 */
import { LLM_MODELS, STT_MODELS } from './models';
import { VOICES } from './voices';

export const CATALOGUE = [
  ...LLM_MODELS.map(m => ({ ...m, kind: 'llm' })),
  ...STT_MODELS.map(m => ({ ...m, kind: 'stt' })),
  ...VOICES.map(v => ({ ...v, kind: 'tts' })),
];

const byKey = new Map(CATALOGUE.map(e => [`${e.kind}:${e.id}`, e]));

/** Exact match or null. Never falls back to a default: provenance must not show a model that didn't run. */
export const findEntry = (kind, id) => (id ? byKey.get(`${kind}:${id}`) || null : null);
