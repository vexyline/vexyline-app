/**
 * The visible part of a long entry: about two screens of text at first, more
 * as the reader nears the end. Cuts land on a paragraph (or line) boundary
 * and never inside a ``` fence, so Markdown renders correctly.
 */
// Round 126: by the window's width too — a desktop window holds ~3× the characters per line of a
// phone, and two "phone screens" of text filled less than one there.
export const firstWindow = (screenH, screenW = 400) => {
  const perLine = Math.min(160, Math.max(45, Math.round((Number(screenW) || 400) / 8.5)));
  return Math.max(2500, Math.round((screenH / 22) * perLine * 2));
};
export const WINDOW_STEP = 5000;

export function cutAt(text, limit) {
  const t = String(text || '');
  if (t.length <= limit) return t;
  let i = t.lastIndexOf('\n\n', limit);
  if (i < limit * 0.5) i = t.lastIndexOf('\n', limit);
  if (i < limit * 0.5) i = limit;
  let out = t.slice(0, i);
  // Inside an open code fence: show it to its end.
  if (((out.match(/^\s*```/gm) || []).length) % 2 === 1) {
    const close = t.indexOf('```', i);
    if (close >= 0) { const eol = t.indexOf('\n', close); out = t.slice(0, eol < 0 ? t.length : eol); }
  }
  return out;
}
