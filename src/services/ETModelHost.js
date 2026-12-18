import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ensureExecutorch } from './etInit';

// Loaded lazily: in Expo Go the native module is missing and requiring the
// engines throws. `Provider` is just the "engines are loadable" flag now.
let Provider = null;
let LLMEngine = null;
let TTSEngine = null;
let STTEngine = null;
let EmbedEngine = null;
try {
  // eslint-disable-next-line global-require
  ({ LLMEngine, TTSEngine, STTEngine, EmbedEngine } = require('./ETModelProvider'));
  Provider = LLMEngine;
} catch (e) {
  if (__DEV__) console.log('[ET] engines unavailable:', e?.message);
}

/**
 * Renders the three engines BESIDE the app, each keyed on its own model id.
 * It renders no children: wrapping the navigator meant (a) every model switch
 * remounted the whole app, and (b) the switch from <Unavailable> to
 * <Provider> once ExecuTorch was ready remounted it once more at startup.
 */
export default function ETModelHost({ llmId, voiceId, sttId, embedId = null, onStatusChange }) {
  const [ready, setReady] = useState(false);
  const status = useRef({ available: false });

  useEffect(() => {
    if (!Provider) return undefined;
    let alive = true;
    ensureExecutorch().then(ok => { if (alive) setReady(ok); });
    return () => { alive = false; };
  }, []);

  const onStatus = useCallback((patch) => {
    status.current = { ...status.current, available: true, ...patch };
    onStatusChange?.(status.current);
  }, [onStatusChange]);

  if (!Provider || !ready) return null;
  return (
    <>
      {!!llmId && <LLMEngine key={`llm:${llmId}`} modelId={llmId} onStatus={onStatus} />}
      <TTSEngine key={`tts:${voiceId}`} voiceId={voiceId} onStatus={onStatus} />
      <STTEngine key={`stt:${sttId}`} modelId={sttId} onStatus={onStatus} />
      {!!embedId && !!EmbedEngine && <EmbedEngine key={`emb:${embedId}`} modelId={embedId} />}
    </>
  );
}
