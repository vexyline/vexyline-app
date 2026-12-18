/**
 * What this installation can actually do right now, and what it is missing.
 *
 * A snapshot is taken at session start and stamped on every artifact an
 * assistant makes (capabilities_snapshot), so a later reader knows what the
 * work was produced with. `toolGaps` is the list of things that are NOT
 * available — the assistant is told them in one line, so it says "web search
 * isn't set up" instead of promising a search it cannot run, and so a
 * follow-up session can see which gaps mattered.
 */
import { connectionForRole, connectionsList, isModelConnection } from '../llm/registry';
import { searchEngineLabel } from '../search';
import { speechConnection } from '../llm/speech';
import { currentEmbedder } from '../rag/embed';
import { visionTiers } from '../vision/describe';
import { isTTSAvailable, isLLMAvailable, ttsLang } from '../executorchService';
import { SESSION_ID } from '../session';

/** @param assistant used for vision (its own models may be able to see) */
export function capabilitiesSnapshot(assistant = null) {
  const providers = connectionsList().filter(c => c.id !== 'local' && isModelConnection(c));
  const chat = connectionForRole('chat');
  return {
    session_id: SESSION_ID,
    at: new Date().toISOString(),
    chat: chat?.id === 'local' ? 'device' : (chat?.label || null),
    providers: providers.map(c => c.label || c.kind),
    device_model: isLLMAvailable?.() || false,
    web_search: searchEngineLabel() || null,
    wikipedia: true,
    read_page: true,
    documents: true,
    ocr: false,                                  // no OCR engine yet
    vision: visionTiers(assistant).length > 0,
    embeddings: !!currentEmbedder(),
    speech_device: isTTSAvailable?.() ? (ttsLang?.() || true) : false,
    speech_provider: !!speechConnection(assistant),
    proxies: false,
  };
}

/** The missing capabilities, shortest useful wording, for the prompt. */
export function toolGaps(snapshot) {
  const gaps = [];
  if (!snapshot.web_search) gaps.push('web search (only Wikipedia)');
  if (!snapshot.vision) gaps.push('seeing images');
  if (!snapshot.ocr) gaps.push('OCR (scanned pages and photos of text)');
  if (!snapshot.embeddings) gaps.push('semantic search (keyword only)');
  if (!snapshot.speech_device && !snapshot.speech_provider) gaps.push('speech');
  return gaps;
}

export function capabilitiesLine(assistant) {
  const snap = capabilitiesSnapshot(assistant);
  const gaps = toolGaps(snap);
  return gaps.length ? `Not available in this app right now: ${gaps.join('; ')}. Never offer to do these; say they are not set up.` : null;
}
