/**
 * The call's layout, live (round 137): who spoke when (for "who matters most"), the speaker on the
 * stage with its hold (services/calls/callLayout), and the measured room for tiles.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutCall, nextSpeaker, HOLD_MS } from '../../services/calls/callLayout';

export function useCallLayout({ people, me, speaking, mode, pinned, w, h }) {
  const lastSpoke = useRef({});
  const [speaker, setSpeaker] = useState({ key: null, quietSince: null });
  const [tick, setTick] = useState(0);
  // Who spoke when: the newest speakers come first when not everyone fits.
  useEffect(() => {
    const now = Date.now();
    for (const k of speaking) lastSpoke.current[k] = now;
    setSpeaker(s => nextSpeaker(s, speaking, now, me));
  }, [speaking, me]);
  // While the stage's speaker is quiet: look again once the hold is over.
  useEffect(() => {
    if (speaker.quietSince == null) return undefined;
    const timer = setTimeout(() => { setSpeaker(s => nextSpeaker(s, speaking, Date.now(), me)); setTick(x => x + 1); }, HOLD_MS + 50);
    return () => clearTimeout(timer);
  }, [speaker, speaking, me]);
  const shape = people.map(p => `${p.key}${p.cam ? 'c' : ''}${p.screen ? 's' : ''}`).join('|');
  return useMemo(() => layoutCall({
    people: people.map(p => ({ key: p.key, cam: !!p.cam, screen: !!p.screen })), me, w, h, mode, pinned,
    speaker: speaker.key, lastSpoke: lastSpoke.current, speaking,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [shape, me, w, h, mode, pinned, speaker.key, speaking, tick]);
}
