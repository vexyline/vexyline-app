/**
 * Text as it should be SPOKEN. Every speech path (message audio, artefact
 * Speak, the system voice fallback) runs text through this, so markdown and
 * code are never read out loud.
 *
 *   **bold**, _it_, # headings, > quotes, list markers   → the words only
 *   [label](url)                                        → the label
 *   bare URLs                                           → "a link to host"
 *   ```code blocks```                                   → "(code omitted)"
 *   `inline code`                                       → its text
 *   tables                                              → rows read as "a, b, c."
 *   [1] citations, ---, <think>…</think>               → dropped
 */
export function speechText(input = '') {
  let t = String(input);
  t = t.replace(/<think>[\s\S]*?<\/think>/gi, ' ');
  // Emoji and pictographs are not words (a voice spells them or stumbles).
  t = t.replace(/\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF]|[\u2600-\u27BF\u2B00-\u2BFF]\uFE0F?|\uFE0F|\u200D/g, ' ');
  t = t.replace(/[ \t]+$/gm, '');
  t = t.replace(/\{\{([^{}|\n]{1,60})\|[^{}\n]*\}\}/g, '$1');   // {{word|/IPA/|lang}} → word
  t = t.replace(/```[\s\S]*?```/g, '\n(code omitted)\n');
  t = t.replace(/`([^`\n]+)`/g, '$1');
  // Tables: drop separator rows, read cells as a list.
  t = t.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, '');
  t = t.replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (m, row) => `${row.split('|').map(c => c.trim()).filter(Boolean).join(', ')}.`);
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');                 // images
  t = t.replace(/\[([^\]]+)\]\((https?:[^)]+|entry:[^)]+)\)/g, '$1');   // links (and links to entries)
  t = t.replace(/https?:\/\/([^\s/)]+)[^\s)]*/g, (m, host) => `a link to ${host.replace(/^www\./, '')}`);
  // Headings and list items end with a pause (a full stop), so they are not
  // run together with the next line ("Ingredients flour sugar…").
  t = t.replace(/^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t#]*$/gm, (m, h) => endSentence(h));       // headings
  t = t.replace(/^[ \t]{0,3}>[ \t]?/gm, '');                              // quotes
  t = t.replace(/^[ \t]*(?:[-*+•]|\d+[.)])[ \t]+(.+)$/gm, (m, item) => endSentence(item)); // list items
  t = t.replace(/^[ \t]*(-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '');              // rules
  t = t.replace(/(\*\*|__)(.+?)\1/g, '$2');                         // bold
  t = t.replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?:;]|$)/g, '$1$2'); // italics
  t = t.replace(/~~(.+?)~~/g, '$1');
  t = t.replace(/[ \t]*\[\d+\](\[\d+\])*/g, '');                          // citations
  // Arrows and bullets in a line are pauses; leftover markup symbols go.
  t = t.replace(/\s*(?:->|=>|→|⇒|⟶|•|·|\|)\s*/g, ', ');
  t = t.replace(/[*#~^`<>{}\\[\]]+/g, ' ');
  t = t.replace(/(\w)_(\w)/g, '$1 $2');                                  // snake_case → words
  // A line that ends without punctuation still ends: a pause, not a run-on.
  t = t.split('\n').map(l => (l.trim() ? endSentence(l.trim()) : '')).join('\n');
  t = t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/,\s*([.!?])/g, '$1').replace(/(^|\n)\s*,\s*/g, '$1');
  return t.trim();
}

/** A sentence's end: a full stop unless it already has one (or a colon / question). */
function endSentence(s) {
  const x = String(s).trim();
  if (!x) return x;
  return /[.!?…:;,。！？]["')\]»]*$/.test(x) ? x : `${x}.`;
}
