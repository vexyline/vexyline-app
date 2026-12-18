import { useMemo, useState, useCallback } from 'react';

/**
 * Original plus every translation as ONE cycling list rendered in place.
 * Stacking a translation block under every bubble doubled the height of the
 * room and doubled the cost of scrolling it.
 */
export function useMessageViews(message, myLang, onViewLangChange) {
  const views = useMemo(() => {
    const list = [{
      lang: message.sourceLang || null,
      text: message.originalText,
      original: true,
    }];
    Object.entries(message.translations || {}).forEach(([lang, txt]) => {
      if (txt && lang !== message.sourceLang) list.push({ lang, text: txt, original: false });
    });
    return list;
  }, [message.translations, message.sourceLang, message.originalText]);

  const defaultIdx = useMemo(() => {
    // Restore the view the reader left on, if it's still in the list.
    if (message.viewLang) {
      const saved = views.findIndex(v => v.lang === message.viewLang);
      if (saved >= 0) return saved;
    }
    const mine = views.findIndex(v => !v.original && v.lang === myLang);
    if (mine > 0) return mine;
    return views.length > 1 ? 1 : 0;
  }, [views, myLang, message.viewLang]);

  const [pinned, setPinned] = useState(null);
  const idx = Math.min(pinned ?? defaultIdx, views.length - 1);

  const cycle = useCallback(() => {
    setPinned(cur => {
      const next = (((cur ?? defaultIdx) + 1) % views.length);
      onViewLangChange?.(message.id, views[next]?.lang ?? null);
      return next;
    });
  }, [defaultIdx, views, message.id, onViewLangChange]);

  return { views, active: views[idx] || views[0], hasAlt: views.length > 1, cycle };
}
