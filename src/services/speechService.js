import * as Speech from 'expo-speech';

// Map language codes to BCP-47 locale codes for TTS
const LANG_TO_LOCALE = {
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-PT',
  it: 'it-IT',
  nl: 'nl-NL',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  ar: 'ar-SA',
  hi: 'hi-IN',
  tr: 'tr-TR',
  pl: 'pl-PL',
  sv: 'sv-SE',
  da: 'da-DK',
  fi: 'fi-FI',
  nb: 'nb-NO',
  cs: 'cs-CZ',
  uk: 'uk-UA',
  ro: 'ro-RO',
  he: 'he-IL',
  th: 'th-TH',
  vi: 'vi-VN',
  id: 'id-ID',
  ms: 'ms-MY',
};

class SpeechService {
  constructor() {
    this.isSpeaking = false;
    this.queue = [];
    this.currentOptions = {};
  }

  async speak(text, lang = 'en', opts = {}) {
    if (!text) return;
    const locale = LANG_TO_LOCALE[lang] || `${lang}-${lang.toUpperCase()}`;
    const options = {
      language: locale,
      pitch: opts.pitch || 1.0,
      rate: opts.rate || 1.0,
      onDone: () => {
        this.isSpeaking = false;
        this._processQueue();
      },
      onStopped: () => {
        this.isSpeaking = false;
      },
      onError: () => {
        this.isSpeaking = false;
        this._processQueue();
      },
    };

    if (this.isSpeaking) {
      if (opts.queue) {
        this.queue.push({ text, locale, options });
      } else {
        // Interrupt
        await this.stop();
        this._doSpeak(text, options);
      }
    } else {
      this._doSpeak(text, options);
    }
  }

  _doSpeak(text, options) {
    this.isSpeaking = true;
    Speech.speak(text, options);
  }

  _processQueue() {
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      this._doSpeak(next.text, next.options);
    }
  }

  async stop() {
    this.queue = [];
    if (this.isSpeaking) {
      await Speech.stop();
      this.isSpeaking = false;
    }
  }

  async getAvailableVoices() {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      return voices;
    } catch {
      return [];
    }
  }

  async isSpeechAvailable() {
    try {
      return await Speech.isSpeakingAsync();
    } catch {
      return false;
    }
  }
}

export const speechService = new SpeechService();
export default speechService;
