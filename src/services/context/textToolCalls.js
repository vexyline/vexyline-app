/**
 * Tool calls a model WROTE as text instead of making them (round 127).
 *
 * Seen on 15 Dec: asked for a goal that fires on new RSS items, Vexy answered with
 *   <invoke name="set_goal"><parameter name="goal">…</parameter>…</invoke>
 *   <tool_result>{"ok": true, "goal_id": "goal_local_…", "message": "Meta creada y activa."}…
 * as its reply. Nothing ran — the "result" was the model's own invention — and the person was
 * told the goal existed. Other models write `<tool_call>{"name": …, "arguments": …}</tool_call>`.
 *
 * Here: such text becomes the real calls it describes (they then run, with every check a call
 * made the normal way gets), and whatever the model wrote after them — its made-up results — is
 * dropped. Where calls cannot run (the round offers no tools), the markup is taken out and the
 * reply says plainly that nothing was done.
 */

// Where a model starts making up what its call returned: nothing after this is real.
const MADE_UP = /<\/?(?:tool_result|tool_response|function_results|function_result|result)\b[^>]*>|\|tool_result>|<\|tool_response\|>/i;
const START = /<function_calls>|<invoke\s+name=|<tool_call>|<\|tool_call\|>/i;
const NAME_OK = /^[a-z][a-z0-9_]{1,48}$/i;
// Made-up results that give themselves away even without a call before them.
const MADE_UP_ALONE = /<tool_result\b|\|tool_result>|<function_results>/i;
// Code blocks are shown, not run: someone asked how such a call looks.
const masked = (s) => s.replace(/```[\s\S]*?(?:```|$)/g, m => ' '.repeat(m.length));
const searchIn = (s, re) => masked(s).search(re);

function value(raw) {
  const v = String(raw).trim();
  if (/^(true|false|null|-?\d+(\.\d+)?)$/.test(v) || /^[[{][\s\S]*[\]}]$/.test(v)) {
    try { return JSON.parse(v); } catch { /* text after all */ }
  }
  return v;
}

function params(body) {
  const args = {};
  const re = /<parameter\s+name="([^"]+)"\s*>([\s\S]*?)(?:<\/parameter>|(?=<parameter\s+name=)|(?=<\/invoke>)|$)/gi;
  let m;
  while ((m = re.exec(body))) {
    if (!NAME_OK.test(m[1])) continue;
    args[m[1]] = value(m[2]);
  }
  return args;
}

/**
 * The calls written in `text`, or null when there are none. `known`: names of tools that exist
 * (a `<parameter name="set_goal">` used as the opening of a call counts only for a known tool).
 * → { before: what it said before the first call, calls: [{ id, name, args }] }. Pure — tested.
 */
export function parseTextToolCalls(text, known = new Set()) {
  let s = String(text || '');
  const cut = searchIn(s, MADE_UP);
  if (cut >= 0) s = s.slice(0, cut);
  // A known tool's name used as a parameter that opens the others (a model's slip of the same idea).
  s = s.replace(/<parameter\s+name="([a-z][a-z0-9_]*)"\s*>(\s*<parameter\s+name=)/gi, (all, n, rest) => (known.has(n) ? `<invoke name="${n}">${rest}` : all));
  const first = searchIn(s, START);
  if (first < 0) return null;
  s = s.slice(0, first) + masked(s.slice(first)).replace(/ +$/, '') + '';
  // (a fenced block after the first call is blanked, so a call shown inside it is not read)
  const calls = [];
  const inv = /<invoke\s+name="([^"]+)"\s*>([\s\S]*?)(?:<\/invoke>|(?=<invoke\s+name=)|$)/gi;
  let m;
  while ((m = inv.exec(s))) {
    if (NAME_OK.test(m[1])) calls.push({ name: m[1], args: params(m[2]) });
  }
  const tc = /<(?:tool_call|\|tool_call\|)>\s*([\s\S]*?)\s*(?:<\/tool_call>|<\|\/tool_call\|>|$)/gi;
  while ((m = tc.exec(s))) {
    try {
      const j = JSON.parse(m[1]);
      const name = j?.name || j?.function?.name || j?.tool;
      let args = j?.arguments ?? j?.parameters ?? j?.args ?? j?.function?.arguments ?? {};
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
      if (NAME_OK.test(String(name || ''))) calls.push({ name: String(name), args: args && typeof args === 'object' ? args : {} });
    } catch { /* not a call */ }
  }
  if (!calls.length) return null;
  return {
    before: s.slice(0, first).trim(),
    calls: calls.slice(0, 8).map((c, i) => ({ id: `text_call_${Date.now().toString(36)}_${i}`, ...c })),
  };
}

/**
 * `text` without written-out calls and anything made up after them; `note` (if given) says
 * so where they were. For a reply that could not run them, and for old replies in the history
 * (a model copies what it sees itself having written). Pure — tested.
 */
export function stripTextToolCalls(text, note = '') {
  const s = String(text || '');
  const first = searchIn(s, START);
  const made = first >= 0 ? searchIn(s, MADE_UP) : searchIn(s, MADE_UP_ALONE);
  const at = [first, made].filter(i => i >= 0);
  if (!at.length) return s;
  const head = s.slice(0, Math.min(...at)).trim();
  return [head, note].filter(Boolean).join(head ? '\n\n' : '');
}

/** Whether `text` holds a written-out call (cheap). */
export const hasTextToolCall = (text) => searchIn(String(text || ''), START) >= 0 || searchIn(String(text || ''), MADE_UP_ALONE) >= 0;
