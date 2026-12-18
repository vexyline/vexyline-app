const DAY = 86400000;

/**
 * Relative for two days, then a short date. Called per row, so no Intl
 * instance and no allocation beyond the Dates themselves. Math.round, not
 * floor: a DST change makes one day 23 or 25 hours long.
 */
export function shortDate(ts, tr) {
  const then = new Date(ts).setHours(0, 0, 0, 0);
  const today = new Date().setHours(0, 0, 0, 0);
  const days = Math.round((today - then) / DAY);
  if (days <= 0) return tr('notebook.today', 'Today');
  if (days === 1) return tr('notebook.yesterday', 'Yesterday');
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}
