/**
 * The order the Notebook was showing when an entry was opened — its filters,
 * its search, its open folder — so the entry screen can move to the next or
 * previous one (pull past the end / the top) through exactly that list.
 *
 * A snapshot of ids, taken on open: cheap, and stable while you browse (a
 * new entry landing meanwhile does not shift what "next" means).
 */
let order = [];

export function setBrowseOrder(ids) {
  order = Array.isArray(ids) ? ids.slice() : [];
}

/** → { prev, next } ids around `id` in that list (null at either end, or if it isn't in it). */
export function neighbours(id) {
  const i = order.indexOf(id);
  if (i < 0) return { prev: null, next: null };
  return { prev: i > 0 ? order[i - 1] : null, next: i < order.length - 1 ? order[i + 1] : null };
}
