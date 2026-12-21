/**
 * Round 177 — "voice mode doesn't work on the Android app … make it faster using the phone's built-in
 * speech recognition". Which way of hearing goes first, and which recogniser errors mean "try another".
 * Pure — tested.
 */

/**
 * The order the ways of hearing are tried in:
 *  - phone:    the phone's own recogniser (words while you speak; nothing uploaded and waited for)
 *  - hosted:   the Speech to text provider (a recording, written down by the provider)
 *  - ondevice: the Whisper model in the app
 *  - native:   the phone's recogniser with the provider after it (the old fallback), or the demo
 * On a phone with its recogniser and "phone first" on, it goes first; otherwise the order is as before.
 */
export function engineOrder({ phone = false, phoneFirst = true, provider = false, onDevice = false } = {}) {
  const rest = [...(provider ? ['hosted'] : []), ...(onDevice ? ['ondevice'] : []), 'native'];
  return phone && phoneFirst ? ['phone', ...rest.filter((e) => e !== 'native'), 'native'] : rest;
}

/**
 * The recogniser's errors that mean "it cannot work here" (no speech service on the phone, its language
 * not installed, a cloud-only recogniser offline…) — the next way of hearing is tried instead. "Nothing
 * was said" and a refused microphone are not among them: those are told to the person.
 */
const CANNOT = new Set(['service-not-allowed', 'language-not-supported', 'network', 'client', 'busy', 'unknown', 'audio-capture', 'native-unavailable', 'server']);
export const cannotRecognize = (err) => CANNOT.has(String(err?.code || err?.error || err || ''));

/**
 * Errors that only mean nothing was heard (silence, a timeout, a stop): not a failure to show. In
 * hands-free the mic just listens again; otherwise it quietly stops.
 */
const QUIET = new Set(['no-speech', 'speech-timeout', 'aborted', 'no-match']);
export const quietSttError = (err) => QUIET.has(String(err?.code || err?.error || err || ''));
