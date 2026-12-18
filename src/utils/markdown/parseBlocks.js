/**
 * Streaming-safe block split. Tokens are appended, so the LAST block is
 * usually incomplete: an unterminated ``` is a code block still arriving, not
 * a parse error. Every block carries `closed` so the renderer can withhold
 * affordances (copy) until the fence lands.
 *
 * Deliberately NOT a markdown parser. Fences and <think> are the two things
 * that must never render as literal text; bold and lists can wait.
 */
const FENCE = /^```([\w+-]*)\s*$/;

export function parseBlocks(src = '') {
  const out = [];

  // <think>…</think> is not markdown — pull it out before anything else.
  let rest = src.replace(/<think>([\s\S]*?)(<\/think>|$)/gi, (_, body, close) => {
    out.push({ type: 'reasoning', text: body.trim(), closed: !!close });
    return '';
  });

  let mode = 'text', buf = [], lang = '';
  const flushText = () => {
    const text = buf.join('\n').trim();
    if (text) out.push({ type: 'text', text });
    buf = [];
  };

  for (const line of rest.split('\n')) {
    const m = FENCE.exec(line.trim());
    if (m && mode === 'text') { flushText(); mode = 'code'; lang = m[1] || ''; continue; }
    if (m && mode === 'code') {
      out.push({ type: 'code', lang, text: buf.join('\n'), closed: true });
      buf = []; mode = 'text'; continue;
    }
    buf.push(line);
  }

  if (mode === 'code') out.push({ type: 'code', lang, text: buf.join('\n'), closed: false });
  else flushText();

  return out;
}
