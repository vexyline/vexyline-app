/**
 * Several photos on a message, laid out as JUSTIFIED ROWS at their own shapes
 * (round 33 M6): each row fills the width, its photos keep their aspect
 * ratios; a last short row is not stretched taller than the rest.
 * → [{ height, items: [{ index, width }] }]
 */
export function photoRows(ratios, width, { gap = 4, target = 2.6, maxPerRow = 3 } = {}) {
  const rs = ratios.map(r => Math.max(0.5, Math.min(2.2, Number.isFinite(r) && r > 0 ? r : 1)));
  if (rs.length === 1) {
    const r = Math.max(0.6, Math.min(1.8, rs[0]));
    return [{ height: Math.round(width / r), items: [{ index: 0, width }] }];
  }
  const rowH = width / target;
  const rows = [];
  let cur = [];
  let sum = 0;
  const close = (stretch) => {
    const room = width - gap * (cur.length - 1);
    const h = stretch ? room / sum : Math.min(rowH * 1.15, room / sum);
    rows.push({ height: Math.round(h), items: cur.map(i => ({ index: i, width: Math.round(rs[i] * h) })) });
    cur = []; sum = 0;
  };
  rs.forEach((r, i) => {
    cur.push(i); sum += r;
    if (sum * rowH >= width - gap * (cur.length - 1) || cur.length === maxPerRow) close(true);
  });
  if (cur.length) {
    // A lone photo left over joins the row before (when that row has room) instead of sitting alone.
    if (cur.length === 1 && rows.length && rows[rows.length - 1].items.length < maxPerRow) {
      const prev = rows.pop();
      cur = [...prev.items.map(x => x.index), ...cur];
      sum = cur.reduce((n, i) => n + rs[i], 0);
      close(true);
    } else close(false);
  }
  // Rounding: the last photo of a stretched row takes up the leftover pixels.
  for (const row of rows) {
    const used = row.items.reduce((n, x) => n + x.width, 0) + gap * (row.items.length - 1);
    if (Math.abs(width - used) <= 3) row.items[row.items.length - 1].width += width - used;
  }
  return rows;
}
