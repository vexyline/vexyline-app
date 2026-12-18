/**
 * Instant offline coverage for the phrases a face-to-face conversation opens
 * and closes with. No model, no download, no latency — the first exchange in a
 * new room works before anything has finished loading.
 *
 * Keys are lowercased and trimmed by the caller. Keep entries short: this is
 * for fixed phrases, not a translation memory. Anything with variable parts
 * belongs to a real tier.
 *
 * PASTE YOUR EXISTING PAIRS BELOW — the entries here are the shape, not the
 * content, and the ones you already had should replace them verbatim.
 */
export const PHRASE_DICT = {
  'en|es': {
    hello: 'hola',
    hi: 'hola',
    'good morning': 'buenos días',
    'good night': 'buenas noches',
    'thank you': 'gracias',
    thanks: 'gracias',
    please: 'por favor',
    yes: 'sí',
    no: 'no',
    sorry: 'lo siento',
    'excuse me': 'disculpe',
    goodbye: 'adiós',
    'how are you': '¿cómo estás?',
    'i don\'t understand': 'no entiendo',
    'where is the bathroom': '¿dónde está el baño?',
    'how much is it': '¿cuánto cuesta?',
    help: 'ayuda',
  },
  'es|en': {
    hola: 'hello',
    'buenos días': 'good morning',
    'buenas noches': 'good night',
    gracias: 'thank you',
    'por favor': 'please',
    sí: 'yes',
    no: 'no',
    'lo siento': 'sorry',
    disculpe: 'excuse me',
    adiós: 'goodbye',
    '¿cómo estás?': 'how are you',
    'no entiendo': 'i don\'t understand',
    ayuda: 'help',
  },
};

export default PHRASE_DICT;
