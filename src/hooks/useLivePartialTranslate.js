/**
 * useLivePartialTranslate — translates a growing partial transcript without
 * flooding the pipeline.
 *
 * Rules, in order of how much they matter:
 *  - one in-flight request at a time; the newest text wins on completion
 *  - a monotonic sequence number drops out-of-order results, so a slow
 *    translation of "hola" can't overwrite a fresh one of "hola qué tal"
 *  - nothing under minChars is sent (MLKit guesses badly below ~12 chars, and
 *    a wrong guess poisons the STT hint for the next recording)
 *  - re-sends only when the text grew by `growth` chars OR `interval` elapsed
 */
import { useCallback, useEffect, useRef } from 'react';

export function useLivePartialTranslate({
  enabled, sourceLang, targetLang, hints, translate, onResult,
  minChars = 12, growth = 8, interval = 450,
}) {
  const latest  = useRef('');
  const sentAt  = useRef(0);
  const sentLen = useRef(0);
  const inFlight = useRef(false);
  const seq = useRef(0);
  const applied = useRef(0);
  const timer = useRef(null);

  const flush = useCallback(async () => {
    if (!enabled || inFlight.current) return;
    const text = latest.current.trim();
    if (text.length < minChars) return;
    if (text.length - sentLen.current < growth && Date.now() - sentAt.current < interval) return;

    inFlight.current = true;
    sentLen.current = text.length;
    sentAt.current = Date.now();
    const mine = ++seq.current;

    try {
      const out = await translate(text, sourceLang, targetLang, hints);
      if (mine > applied.current) { applied.current = mine; onResult?.(out, text); }
    } catch { /* live preview — a failure is not worth surfacing */ }
    finally {
      inFlight.current = false;
      if (latest.current.trim().length - sentLen.current >= growth) flush();
    }
  }, [enabled, sourceLang, targetLang, hints, translate, onResult, minChars, growth, interval]);

  const push = useCallback((text) => {
    latest.current = text || '';
    if (!enabled) return;
    if (timer.current) return;
    timer.current = setTimeout(() => { timer.current = null; flush(); }, interval);
  }, [enabled, flush, interval]);

  const reset = useCallback(() => {
    latest.current = ''; sentLen.current = 0; sentAt.current = 0;
    seq.current = 0; applied.current = 0;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
  }, []);

  useEffect(() => reset, [reset]);

  return { push, reset };
}
