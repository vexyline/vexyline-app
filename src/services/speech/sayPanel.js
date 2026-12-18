/**
 * The pronunciation panel's state (a tiny store): which word it shows and
 * what the voice is doing. Words in messages only CALL show() — they hold no
 * state, so tapping one never re-renders (or moves) the message.
 */
import { speakWord } from './speakWord';

let state = { open: false, word: '', ipa: '', lang: '', status: 'idle', note: '' };
const subs = new Set();
const set = (p) => { state = { ...state, ...p }; subs.forEach(fn => fn(state)); };

export const sayState = () => state;
export const subscribeSay = (fn) => { subs.add(fn); return () => subs.delete(fn); };

export async function playCurrent() {
  if (!state.word) return;
  set({ status: 'playing', note: '' });
  const r = await speakWord(state.word, state.lang).catch(() => ({ ok: false, reason: 'Could not play it.' }));
  set({ status: r.ok ? 'done' : 'failed', note: r.ok ? r.note || '' : r.reason, needsVoice: !!r.needsVoice });
}

export function showSay({ word, ipa, lang }) {
  set({ open: true, word, ipa, lang: lang || '', status: 'idle', note: '', needsVoice: false });
  playCurrent();
}

export const closeSay = () => set({ open: false });
