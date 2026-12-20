/**
 * A TRANSLATION ARRIVING (round 139 — "something for WOW effects"): the moment a message turns into your
 * language, the new words ink in from the first to the last — already-written in full colour, a short
 * accent-coloured front, the rest faint (the same letters, so nothing jumps about and every script,
 * right-to-left included, reads correctly). Half a second, once, only for a translation that just
 * landed; never with "reduce motion", never for long or formatted text (MessageContent shows those).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { TrailSpacer } from './MessageContent';

export const INK_MS = 520;
export const INK_MAX = 280;
const FRONT = 3;

/** May this text ink in? Plain and short: Markdown, code and long text are shown at once. Pure — tested. */
export function inkable(text) {
  const s = String(text || '');
  if (!s.trim() || s.length > INK_MAX) return false;
  if (/[*_`#|>[\]]|https?:\/\//.test(s)) return false;
  return (s.match(/\n/g) || []).length <= 3;
}

/** The text at `progress` (0…1) → { done, front, rest } (by characters, not UTF-16 halves). Pure — tested. */
export function inkSplit(text, progress) {
  const chars = Array.from(String(text || ''));
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  // Ease out: quick at first, settling at the end.
  const at = Math.round(chars.length * (1 - (1 - p) ** 2));
  const frontEnd = Math.min(chars.length, at + (p >= 1 ? 0 : FRONT));
  return { done: chars.slice(0, at).join(''), front: chars.slice(at, frontEnd).join(''), rest: chars.slice(frontEnd).join('') };
}

/** Plays once, then calls onDone (the bubble shows its real content again). */
export default function InkReveal({ text, style, accent, ghost, onDone, trail = null }) {
  const [p, setP] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let raf = null;
    const t0 = Date.now();
    const step = () => {
      const x = Math.min(1, (Date.now() - t0) / INK_MS);
      setP(x);
      if (x < 1) raf = requestAnimationFrame(step);
      else done.current?.();
    };
    raf = requestAnimationFrame(step);
    return () => { if (raf != null) cancelAnimationFrame(raf); };
  }, []);
  const parts = inkSplit(text, p);
  return (
    <Text style={style} accessibilityLabel={text}>
      {parts.done}
      {!!parts.front && <Text style={{ color: accent }}>{parts.front}</Text>}
      {!!parts.rest && <Text style={{ color: ghost }}>{parts.rest}</Text>}
      <TrailSpacer trail={trail} />
    </Text>
  );
}
