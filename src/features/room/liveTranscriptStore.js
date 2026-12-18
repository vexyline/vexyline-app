import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * The in-flight utterance: high-frequency, throwaway, owned by one view.
 *
 * It used to be an optimistic Redux message patched on every partial — ten
 * dispatches a second, each re-rendering the whole list and each writing
 * non-committed text into persisted state. That is why partials appeared
 * wrong then corrected themselves, and why the mic felt slow.
 *
 * phase:
 *   'idle'      nothing happening
 *   'recording' transcript growing; text/translated update constantly
 *   'pending'   speech finished, message NOT sent — user can post, edit,
 *               improve, re-record or discard it
 */
export function createLiveTranscriptStore() {
  let state = { phase: 'idle', text: '', translated: '', busy: false, committed: '' };
  const subs = new Set();
  const emit = () => { subs.forEach(f => f()); };
  const set = (patch) => { state = { ...state, ...patch }; emit(); };

  return {
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    get: () => state,

    begin:         () => set({ phase: 'recording', text: '', translated: '', busy: false, committed: '' }),
    finishing: () => set({ phase: 'finishing' }),
    /** Round 138: the final text is being sent — the same bubble keeps it (and its translation) until
     *  the message is in the room; it never empties first. */
    sending: (text) => set({ phase: 'sending', text: text || state.text, committed: '' }),
    setText: (text) => {
      if (state.phase !== 'recording') return;
      const next = text || '';
      // A new segment restarts `finalized` at ''. Never let the bubble go backwards
      // within one utterance — commit what we had and append.
      if (next.length < state.text.length && !state.text.startsWith(next)) {
        set({ committed: state.text, text: state.text + ' ' + next });
        return;
      }
      set({ text: state.committed ? state.committed + ' ' + next : next });
    },
    setTranslated: (translated) => { if (state.phase === 'recording') set({ translated }); },
    /** Speech ended with content — hand it to the user, don't send it. */
    hold:          (text) => set({ phase: 'pending', text, busy: false, committed: ''  }),
    setPending:    (text) => set({ text, busy: false, committed: ''  }),
    setBusy:       (busy) => set({ busy }),
    reset:         () => set({ phase: 'idle', text: '', translated: '', busy: false, committed: ''  }),
  };
}

export const LiveTranscriptContext = createContext(null);

export function useLiveTranscript() {
  const store = useContext(LiveTranscriptContext);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Imperative handle for callbacks that must not re-render on every change. */
export function useLiveTranscriptStore() {
  return useContext(LiveTranscriptContext);
}
