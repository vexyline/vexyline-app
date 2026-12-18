import { useEffect, useRef, useCallback } from 'react';
import {
  useLLM as useETLLM, useTextToSpeech, useSpeechToText, models,
} from 'react-native-executorch';
import modelManager from './models/modelManager';

import { registerLLM, registerTTS, registerSTT, registerEmbed, setEmbedStatus } from './executorchService';
import * as ETLib from 'react-native-executorch';
import { getEmbedModel } from '../constants/embedModels';
import { getLLMModel, getSTTModel } from '../constants/models';
import { getVoice } from '../constants/voices';

/*
 * THREE ENGINES, EACH KEYED ON ITS OWN MODEL (see ETModelHost). ExecuTorch
 * hooks bind one model for their lifetime, so a new model = a fresh mount —
 * but only of THAT engine: switching the voice no longer reloads the
 * assistant model, and nothing here wraps the navigator (it used to, keyed on
 * all three ids, so any switch remounted the whole app and threw the user out
 * of Settings).
 *
 * Each engine registers itself with executorchService, reports readiness and
 * download progress to modelManager (the engine is the authority for the
 * models it binds), and unregisters only itself on unmount.
 */

export function LLMEngine({ modelId, onStatus }) {
  const llmModel = getLLMModel(modelId);
  // The factory is called once per mount (keyed upstream).
  const llm = useETLLM({ model: llmModel.factory() });
  const subscribers = useRef(new Set());

  useEffect(() => {
    const text = llm.response || '';
    subscribers.current.forEach(cb => {
      try { cb(text); } catch { /* a bad subscriber must not stop the stream */ }
    });
  }, [llm.response]);

  const subscribeTokens = useCallback((cb) => {
    subscribers.current.add(cb);
    return () => subscribers.current.delete(cb);
  }, []);

  useEffect(() => {
    modelManager.reportEngine(llmModel.id, { ready: !!llm.isReady, progress: llm.downloadProgress });
    if (llm.isReady) modelManager.refresh();
  }, [llmModel.id, llm.isReady, llm.downloadProgress]);

  useEffect(() => {
    registerLLM(
      llm.isReady ? (chat) => llm.generate(chat) : null,
      subscribeTokens,
      () => llm.interrupt?.(),
      {
        modelId: llmModel.id, label: llmModel.label,
        ready: !!llm.isReady,
        downloadProgress: llm.downloadProgress ?? 0,
        error: llm.error || null,
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llm.isReady, llm.downloadProgress, llm.error, llmModel.id, subscribeTokens]);

  useEffect(() => { onStatus?.({ llmReady: !!llm.isReady, llmId: llmModel.id, llmLabel: llmModel.label, downloadProgress: llm.downloadProgress ?? 0, llmError: llm.error || null }); },
    [llm.isReady, llm.downloadProgress, llm.error, llmModel.id, llmModel.label, onStatus]);
  useEffect(() => { if (llm.error) console.warn('[ET] llm error:', llm.error); }, [llm.error]);
  useEffect(() => () => registerLLM(null, null, null, { modelId: llmModel.id, ready: false }), [llmModel.id]);
  return null;
}

export function TTSEngine({ voiceId, onStatus }) {
  const voice = getVoice(voiceId);
  // factory() returns the COMPLETE TextToSpeechModelConfig ({ model,
  // voiceSource, phonemizerConfig }). Pass it FLAT — wrapping it hides
  // phonemizerConfig ("Cannot read property 'taggerSource' of undefined").
  const tts = useTextToSpeech(voice.factory());

  useEffect(() => {
    modelManager.reportEngine(voice.id, { ready: !!tts.isReady, progress: tts.downloadProgress });
    if (tts.isReady) modelManager.refresh();
  }, [voice.id, tts.isReady, tts.downloadProgress]);

  // Kokoro presets are single-language and may not all be 24 kHz:
  // ttsFileService reads `lang` to route text and `sampleRate` for the WAV
  // header (a wrong rate pitch-shifts the file).
  useEffect(() => {
    if (!tts.isReady) return;
    registerTTS(tts.forward, tts.stream, { lang: voice.lang, voiceId: voice.id, sampleRate: tts.sampleRate ?? 24000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tts.isReady, voice.id]);

  useEffect(() => { onStatus?.({ ttsReady: !!tts.isReady, voiceId: voice.id, voiceLang: voice.lang, ttsDownloadProgress: tts.downloadProgress ?? 0, ttsError: tts.error || null }); },
    [tts.isReady, tts.downloadProgress, tts.error, voice.id, voice.lang, onStatus]);
  useEffect(() => { if (tts.error) console.warn('[ET] tts error:', tts.error); }, [tts.error]);
  useEffect(() => () => registerTTS(null, null, null), []);
  return null;
}

export function STTEngine({ modelId, onStatus }) {
  const sttModel = getSTTModel(modelId);
  const vadConfig = models.vad?.fsmn_vad?.();
  const stt = useSpeechToText({
    model: sttModel.factory(models),
    ...(vadConfig ? { vad: vadConfig } : {}),
  });

  useEffect(() => {
    modelManager.reportEngine(sttModel.id, { ready: !!stt.isReady, progress: stt.downloadProgress });
    if (stt.isReady) modelManager.refresh();
  }, [sttModel.id, stt.isReady, stt.downloadProgress]);

  useEffect(() => {
    registerSTT(
      stt.isReady ? {
        stream: (opts) => stt.stream(opts),
        insert: (samples) => stt.streamInsert(samples),
        stop: () => stt.streamStop(),
      } : null,
      {
        modelId: sttModel.id, sampleRate: 16000, multilingual: sttModel.multilingual, hasVAD: !!vadConfig,
        ready: !!stt.isReady, downloadProgress: stt.downloadProgress ?? 0, error: stt.error || null,
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stt.isReady, stt.downloadProgress, stt.error]);

  useEffect(() => { onStatus?.({ sttReady: !!stt.isReady }); }, [stt.isReady, onStatus]);
  useEffect(() => () => registerSTT(null, { modelId: sttModel.id, ready: false }), [sttModel.id]);
  return null;
}

export default LLMEngine;


/**
 * The on-device EMBEDDING engine (semantic search): keyed on its model id like
 * the others; downloads on first use, then registers forward() for
 * services/rag/embed. Without text-embedding support in the installed
 * react-native-executorch, it reports that and does nothing.
 */
const useTextEmbeddingsSafe = ETLib.useTextEmbeddings || (() => null);
export function EmbedEngine({ modelId }) {
  const m = getEmbedModel(modelId);
  const emb = useTextEmbeddingsSafe(m ? { model: m.factory() } : { model: null, preventLoad: true });
  useEffect(() => {
    if (!m || !ETLib.useTextEmbeddings) { setEmbedStatus({ modelId, ready: false, error: 'Text embeddings are not available in this build.' }); return undefined; }
    setEmbedStatus({ modelId, progress: emb?.downloadProgress ?? 0, ready: !!emb?.isReady, error: emb?.error ? String(emb.error.message || emb.error) : null });
    if (emb?.isReady) {
      registerEmbed({ modelId, forward: (t) => emb.forward(t) });
      // Ready → index what isn't embedded by THIS model yet (picking it only
      // started the download; nothing could be embedded then).
      require('./rag').reembedPending?.().catch?.(() => {});   // eslint-disable-line global-require
    }
    return undefined;
  }, [m, modelId, emb?.isReady, emb?.downloadProgress, emb?.error]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => registerEmbed(null), []);
  return null;
}
