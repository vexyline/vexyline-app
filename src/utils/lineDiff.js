/**
 * Line diff for change inspection (workspace history → file → diff), the way
 * GitHub shows it: hunks of changed lines with 3 lines of context, each line
 * with its old / new number. LCS over lines — fine for the file sizes the
 * journal keeps (it stores before/after only for small files).
 *
 *   diffLines(before, after) → { hunks: [{ oldStart, newStart, lines: [{ t: ' '|'+'|'-', text, a, b }] }], added, removed }
 */
const MAX_CELLS = 4_000_000;   // n·m guard: beyond it, everything old is removed and everything new added

/**
 * The same result from line OPERATIONS computed elsewhere (the Rust core's
 * Myers diff: one character per line, ' ' kept, '-' removed, '+' added).
 */
export function diffFromOps(before, after, ops, { context = 3 } = {}) {
  const A = before == null ? [] : String(before).split('\n');
  const B = after == null ? [] : String(after).split('\n');
  const all = [];
  let i = 0; let j = 0;
  for (const c of String(ops)) {
    if (c === ' ') { all.push([' ', A[i]]); i++; j++; } else if (c === '-') all.push(['-', A[i++]]); else if (c === '+') all.push(['+', B[j++]]);
  }
  if (i !== A.length || j !== B.length) return diffLines(before, after, { context });   // ops did not fit: the JS way
  return hunksOf(all, context);
}

export function diffLines(before, after, { context = 3 } = {}) {
  const A = before == null ? [] : String(before).split('\n');
  const B = after == null ? [] : String(after).split('\n');
  // Trim the common head and tail: most edits touch a small region.
  let head = 0;
  while (head < A.length && head < B.length && A[head] === B[head]) head++;
  let tail = 0;
  while (tail < A.length - head && tail < B.length - head && A[A.length - 1 - tail] === B[B.length - 1 - tail]) tail++;
  const a = A.slice(head, A.length - tail); const b = B.slice(head, B.length - tail);
  const ops = [];
  if ((a.length + 1) * (b.length + 1) > MAX_CELLS) {
    a.forEach(x => ops.push(['-', x])); b.forEach(x => ops.push(['+', x]));
  } else {
    // LCS table, then walk it.
    const n = a.length; const m = b.length;
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0; let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { ops.push([' ', a[i]]); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) { ops.push(['-', a[i]]); i++; }
      else { ops.push(['+', b[j]]); j++; }
    }
    while (i < n) ops.push(['-', a[i++]]);
    while (j < m) ops.push(['+', b[j++]]);
  }
  const all = [...A.slice(0, head).map(x => [' ', x]), ...ops, ...A.slice(A.length - tail).map(x => [' ', x])];
  return hunksOf(all, context);
}

function hunksOf(all, context) {
  // Number every line, then keep only changes and their context.
  let na = 0; let nb = 0;
  const numbered = all.map(([t, text]) => {
    if (t === ' ') { na++; nb++; return { t, text, a: na, b: nb }; }
    if (t === '-') { na++; return { t, text, a: na, b: null }; }
    nb++; return { t, text, a: null, b: nb };
  });
  const keep = new Array(numbered.length).fill(false);
  numbered.forEach((l, k) => { if (l.t !== ' ') for (let d = -context; d <= context; d++) if (numbered[k + d]) keep[k + d] = true; });
  const hunks = [];
  let cur = null;
  numbered.forEach((l, k) => {
    if (!keep[k]) { cur = null; return; }
    if (!cur) { cur = { oldStart: l.a ?? (l.b ? na : 0), newStart: l.b ?? 0, lines: [] }; hunks.push(cur); }
    cur.lines.push(l);
  });
  return { hunks, added: numbered.filter(l => l.t === '+').length, removed: numbered.filter(l => l.t === '-').length };
}
