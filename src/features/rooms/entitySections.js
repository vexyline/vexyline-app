/** The entity bar's sections while arranging (round 44 R6) — pure. */
export const DIV_W = 17;   // the gap a section divider takes (round 44 R6)

/** Its section: assistants · people · servers — as the bar shows them. Pure — tested. */
export const sectionOf = (e) => (e?.type === 'server' ? 2 : e?.type === 'assistant' ? 0 : 1);

/**
 * The items grouped by section (the order inside each kept), and for each its
 * slot range [lo, hi] and its x shift (the dividers before it). Pure — tested.
 */
export function sectioned(items) {
  const groups = [[], [], []];
  for (const e of items) groups[sectionOf(e)].push(e);
  const list = [];
  const meta = {};
  let sec = 0;
  for (const g of groups) {
    if (!g.length) continue;
    const lo = list.length;
    const hi = lo + g.length - 1;
    for (const e of g) { meta[e.id] = [lo, hi, sec * DIV_W]; list.push(e); }
    sec += 1;
  }
  return { list, meta, sections: sec };
}

