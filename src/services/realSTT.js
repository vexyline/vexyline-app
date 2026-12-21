/**
 * Real STT module — only imported in production builds.
 * In Expo Go this file is imported but the require() inside
 * is wrapped in try/catch so it fails gracefully.
 */
import { setMicVolume, resetMicLevel } from './speech/micLevel';
import { transcriptionConnection, transcribeHosted } from './llm/transcribe';
import { privateNow } from './e2e/privacy';

/**
 * hosted: the "Speech to text" task is routed to a provider — the recording
 * is kept (persist) and, when you stop, the provider's transcript replaces
 * the live one (falling back to it if the provider fails).
 */
export function startRealSTT(sourceLang, voiceLocale, onPartial, onFinal, onError, { provider = true } = {}) {
  // Round 177: the phone's recogniser alone (voice mode, phone first) — no recording kept, no provider after.
  const hosted = provider !== false && !!transcriptionConnection();
  let audioUri = null;
  let lastText = '';
  let audioWaiters = [];
  let module;
  try {
    module = require('expo-speech-recognition');
  } catch (e) {
    onError('native-unavailable');
    return null;
  }

  const { ExpoSpeechRecognitionModule } = module;

  let subs = [];

  ExpoSpeechRecognitionModule.requestPermissionsAsync()
    .then(({ status }) => {
      if (status !== 'granted') {
        onError('permission-denied');
        return;
      }

      const s1 = ExpoSpeechRecognitionModule.addListener('result', (event) => {
        const text = event.results?.[0]?.transcript || '';
        if (!text) return;
        lastText = text;
        onPartial(text);
        if (event.isFinal) {
          if (!hosted) { cleanup(); onFinal(text); return; }
          finishHosted(text);
        }
      });

      const s2 = ExpoSpeechRecognitionModule.addListener('error', (event) => {
        cleanup();
        onError(event.error || 'unknown');
      });

      const s3 = ExpoSpeechRecognitionModule.addListener('end', () => {
        if (!hosted) cleanup();
        else finishHosted(lastText);   // ended without a final result (short speech)
      });
      // The live level for the voice wave.
      const s4 = ExpoSpeechRecognitionModule.addListener('volumechange', (e) => setMicVolume(e?.value));
      // The kept recording (hosted recognition only).
      const s5 = ExpoSpeechRecognitionModule.addListener('audioend', (e) => {
        audioUri = e?.uri || null;
        audioWaiters.forEach(w => w(audioUri)); audioWaiters = [];
      });

      subs = [s1, s2, s3, s4, s5];

      ExpoSpeechRecognitionModule.start({
        lang: voiceLocale,
        interimResults: true,
        continuous: false,
        // Round 177: sentences with their punctuation where the phone can (Android 13+, iOS).
        addsPunctuation: true,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
        ...(hosted ? { recordingOptions: { persist: true } } : {}),
        // Round 96: from an encrypted room the phone's recogniser works on the phone only.
        ...(privateNow() ? { requiresOnDeviceRecognition: true } : {}),
      });
    })
    .catch(err => {
      onError(err.message);
    });

  function cleanup() {
    subs.forEach(s => { try { s.remove(); } catch { } });
    subs = [];
    resetMicLevel();
  }

  let finishing = false;
  async function finishHosted(liveText) {
    if (finishing) return;
    finishing = true;
    const uri = audioUri || await new Promise((r) => { audioWaiters.push(r); setTimeout(() => r(null), 3000); });
    cleanup();
    let text = null;
    try { text = uri ? await transcribeHosted(uri, { lang: sourceLang }) : null; } catch (e) { console.warn('[STT] provider', e?.message); }
    onFinal(text || liveText);
  }

  return {
    hosted,
    stop: () => {
      cleanup();
      try { ExpoSpeechRecognitionModule.stop(); } catch { }
    },
  };
}
