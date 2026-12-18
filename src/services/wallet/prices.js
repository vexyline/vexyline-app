/**
 * PRICES for the chart (round 99: "a pretty graph … with our holdings"). From CoinGecko's public API
 * (prices only: nothing about you is sent — no address, no amount), kept a few minutes in memory.
 * The chart shows what you hold NOW at each past price (a balance history would need every
 * transaction; the card says so).
 */
const cache = new Map();   // `${id}|${days}` → { at, points }
const TTL = 5 * 60 * 1000;

/**
 * Round 100: the price now and its change over 24 h for many coins in ONE request — for the
 * collapsed "Your holdings" row (the chart's history loads only when it is opened).
 * → { geckoId: { usd, change24 } }
 */
const spotCache = { at: 0, key: '', data: {} };
// Round 120 — "it is taking a long long time to load crypto prices … all the time I see the skeleton and
// maybe in 30 sec I can see the price … when one price is loaded I can see others": every price waited
// for the slowest — Wownero's (Neroswap's markets and their histories) — and the screen waited for the
// balances too. Now each source has its own time limit and is shown as soon as it answers (`onPart`),
// and the last prices stay in memory to show at once.
const TIME = 10_000;
const within = (p, ms = TIME) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('price_timeout')), ms))]);
const lastKnown = {};   // geckoId → { usd, change24 } — shown while the new ones load
export const knownPrices = (ids) => Object.fromEntries((ids || []).filter(id => lastKnown[id]).map(id => [id, lastKnown[id]]));
export async function spotPrices(ids, fresh = false, fetchImpl = globalThis.fetch, onPart = null) {
  const list = [...new Set((ids || []).filter(Boolean))].sort();
  if (!list.length) return {};
  const key = list.join(',');
  if (!fresh && spotCache.key === key && Date.now() - spotCache.at < 60000) return spotCache.data;
  const gecko = list.filter(id => !OWN_SPOT[id]);
  const data = {};
  const got = (part) => { Object.assign(data, part); Object.assign(lastKnown, part); if (onPart && Object.keys(part).length) onPart({ ...part }); };
  let failed = null;
  const geckoDone = gecko.length ? within((async () => {
    const res = await fetchImpl(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(gecko.join(','))}&vs_currencies=usd&include_24hr_change=true`);
    if (!res.ok) throw new Error(`price_http_${res.status}`);
    const j = await res.json();
    got(Object.fromEntries(gecko.filter(id => Number.isFinite(j?.[id]?.usd)).map(id => [id, { usd: j[id].usd, change24: Number.isFinite(j[id].usd_24h_change) ? j[id].usd_24h_change / 100 : null }])));
  })()).catch((e) => { failed = e; }) : null;
  const own = list.filter(i => OWN_SPOT[i]).map(id => within(OWN_SPOT[id](fetchImpl), 15_000).then((p) => { if (p) got({ [id]: p }); }).catch(() => { /* no price: shown without one */ }));
  await Promise.all([geckoDone, ...own]);
  // Nothing at all from CoinGecko (its rate limit) and nothing else: as before, an error.
  if (failed && !Object.keys(data).length) throw failed;
  Object.assign(spotCache, { at: Date.now(), key, data });
  return data;
}

/**
 * Round 108 — "For wow … prices … it can use" Neroswap: its WOW price (the 24 h volume-weighted mean of
 * markets that pass its freshness, spread and volume checks; CORS open; nothing about you is sent).
 * A price Neroswap itself calls stale, or with no market counted, is not used. Pure — tested.
 */
export function neroswapPrice(j) {
  const usd = Number(j?.priceUsd);
  if (!Number.isFinite(usd) || usd <= 0) return null;
  // Round 113 — "in Your holdings it says - instead of number": a price Neroswap marks stale (older
  // than 30 minutes) or counted from no market used to give NO value at all. It is still its price —
  // shown, marked as such.
  return { usd, change24: null, source: 'neroswap', ...(j?.stale === true || Number(j?.eligibleVenueCount) === 0 ? { rough: true } : {}) };
}
/** The last price and its change over the history (oldest → newest). Pure — tested. */
export function fromHistory(points) {
  const ps = (points || []).filter(x => Number.isFinite(x?.p) && x.p > 0);
  if (!ps.length) return null;
  const a = ps[0].p; const b = ps[ps.length - 1].p;
  return { usd: b, change24: ps.length > 1 ? (b - a) / a : null };
}
/**
 * Round 109 — "The price chart for wow is still not displayed": Neroswap's history is per market (a
 * venue and a pair). The pairs it keeps are asked first; WOW against USDT is taken as it is, against
 * XMR or BTC it is multiplied by that coin's dollar price at the same time (CoinGecko).
 * → [{ t, p }] in dollars. Pure parts — tested.
 */
export function pickWowPair(pairs) {
  const by = pairs?.bySource || {};
  const want = ['WOW-USDT', 'WOW-USD', 'WOW-XMR', 'WOW-BTC'];
  for (const pair of want) for (const [source, list] of Object.entries(by)) if ((list || []).includes(pair)) return { source, pair };
  return null;
}
export function inDollars(candles, quote) {
  if (!quote) return candles.map(c => ({ t: c.time * 1000, p: c.close })).filter(x => Number.isFinite(x.p) && x.p > 0);
  const q = [...quote].sort((a, b) => a.t - b.t);
  let j = 0;
  const out = [];
  for (const c of candles) {
    const t = c.time * 1000;
    while (j + 1 < q.length && Math.abs(q[j + 1].t - t) <= Math.abs(q[j].t - t)) j++;
    const p = c.close * (q[j]?.p ?? NaN);
    if (Number.isFinite(p) && p > 0) out.push({ t, p });
  }
  return out;
}
/**
 * Round 112 — "the curve on wownero doesn't really coincide with what I see on neroswap … it has more
 * points": WOW trades on few markets, and one market leaves hours without a trade. Every market
 * Neroswap keeps a WOW pair of (one pair each, dollars first) is read, each in dollars, and they are
 * merged into one step per candle: the volume-weighted price of the markets that traded in it, and
 * an hour with no trade anywhere keeps the last price (a flat step, as exchanges draw it) — not a
 * straight line drawn across the gap. Pure parts — tested.
 */
export function wowMarkets(pairs, max = 4) {
  const by = pairs?.bySource || {};
  const want = ['WOW-USDT', 'WOW-USD', 'WOW-XMR', 'WOW-BTC'];
  const out = [];
  for (const [source, list] of Object.entries(by)) {
    const pair = want.find(x => (list || []).includes(x));
    if (pair) out.push({ source, pair, rank: want.indexOf(pair) });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, max).map(({ source, pair }) => ({ source, pair }));
}
/** series: [[{ t, p, v? }]] → one [{ t, p }] on a `step` (ms) grid from the first trade to `until`
 *  (at most `most` steps: older trades only set the price the first step starts at). */
export function mergeSteps(series, step, until = null, most = 1000) {
  const buckets = new Map();
  for (const list of series) for (const x of list || []) {
    if (!Number.isFinite(x?.p) || x.p <= 0 || !Number.isFinite(x?.t)) continue;
    const k = Math.floor(x.t / step) * step;
    const w = Number.isFinite(x.v) && x.v > 0 ? x.v : 1;
    const b = buckets.get(k) || { pw: 0, w: 0 };
    b.pw += x.p * w; b.w += w;
    buckets.set(k, b);
  }
  const keys = [...buckets.keys()].sort((a, b) => a - b);
  if (!keys.length) return [];
  const last = until != null ? Math.max(keys[keys.length - 1], Math.floor(until / step) * step) : keys[keys.length - 1];
  const first = Math.max(keys[0], last - (most - 1) * step);
  let p = null;
  for (const k of keys) { if (k > first) break; const b = buckets.get(k); p = b.pw / b.w; }
  const out = [];
  for (let k = first; k <= last; k += step) {
    const b = buckets.get(k);
    if (b) p = b.pw / b.w;
    out.push({ t: k, p });
  }
  return out;
}
const RES_MS = { '15m': 15 * 60_000, '1h': 3600_000, '1d': 86400_000 };
const OWN_HISTORY = {
  wownero: async (days, f) => {
    const pr = await f('https://neroswap.com/api/v1/history/pairs');
    if (!pr.ok) throw new Error(`price_http_${pr.status}`);
    const markets = wowMarkets(await pr.json());
    if (!markets.length) return [];
    const hours = Math.min(8760, Math.max(24, Math.round(days * 24)));
    const res = days > 30 ? '1d' : days > 2 ? '1h' : '15m';
    const quotes = {};
    const quote = (id) => (quotes[id] ||= priceHistory(id, days, false, f).catch(() => null));
    const series = await Promise.all(markets.map(async ({ source, pair }) => {
      try {
        const h = await f(`https://neroswap.com/api/v1/history?source=${encodeURIComponent(source)}&pair=${pair}&res=${res}&hours=${hours}`);
        if (!h.ok) return [];
        const candles = (await h.json())?.candles || [];
        const quoteId = pair.endsWith('-XMR') ? 'monero' : pair.endsWith('-BTC') ? 'bitcoin' : null;
        const q = quoteId ? await quote(quoteId) : null;
        if (quoteId && !q) return [];
        const usd = inDollars(candles, q);
        // The candles' WOW volume weighs the markets (when Neroswap gives it).
        const vol = new Map(candles.map(c => [c.time * 1000, Number(c.volume ?? c.baseVolume ?? c.vol)]));
        return usd.map(x => ({ ...x, v: vol.get(x.t) }));
      } catch { return []; }
    }));
    if (!series.some(x => x.length)) throw new Error('price_none');
    return mergeSteps(series, RES_MS[res], Date.now());
  },
};
const OWN_SPOT = {
  // Neroswap's shared price; its 24 h change from the markets' last day. Without its price (an error,
  // the rate limit): the markets' last price (the chart's own source).
  wownero: async (f) => {
    // Round 120: both at once, and the markets' day (only for the 24 h change) within 8 seconds.
    const [day, r] = await Promise.all([
      within(priceHistory('wownero', 1, false, f), 8000).then(fromHistory).catch(() => null),
      f('https://neroswap.com/api/price/wow').catch(() => null),
    ]);
    const p = r?.ok ? neroswapPrice(await r.json().catch(() => null)) : null;
    if (p) return { ...p, change24: day?.change24 ?? null };
    return day ? { ...day, source: 'neroswap-markets', rough: true } : null;
  },
};

export async function priceHistory(geckoId, days = 7, fresh = false, fetchImpl = globalThis.fetch) {
  if (!geckoId) return null;
  const k = `${geckoId}|${days}`;
  const hit = cache.get(k);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.points;
  if (OWN_HISTORY[geckoId]) {
    const points = await OWN_HISTORY[geckoId](days, fetchImpl);
    cache.set(k, { at: Date.now(), points });
    return points;
  }
  const res = await fetchImpl(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(geckoId)}/market_chart?vs_currency=usd&days=${days}`);
  if (!res.ok) throw new Error(`price_http_${res.status}`);
  const j = await res.json();
  const points = (j.prices || []).map(([t, p]) => ({ t, p })).filter(x => Number.isFinite(x.p));
  cache.set(k, { at: Date.now(), points });
  return points;
}

/** Points → an SVG path in a w×h box (with a little room at top and bottom). Pure — tested. */
export function chartPath(points, w, h, pad = 6) {
  if (!points || points.length < 2) return { line: '', area: '', min: null, max: null, xs: [], ys: [] };
  const ps = points.map(x => x.p);
  const min = Math.min(...ps); const max = Math.max(...ps);
  const span = max - min || 1;
  const t0 = points[0].t; const t1 = points[points.length - 1].t; const ts = t1 - t0 || 1;
  const xy = points.map(x => [((x.t - t0) / ts) * w, pad + (1 - (x.p - min) / span) * (h - pad * 2)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const area = `${line}L${w},${h}L0,${h}Z`;
  return { line, area, min, max, xs: xy.map(a => a[0]), ys: xy.map(a => a[1]) };
}
/**
 * Round 112 — "the point is not correctly placed where it should be": the line is drawn by TIME,
 * the point was placed by the point's NUMBER — the same only when the points are evenly spaced
 * (CoinGecko's are; a market's candles skip hours without trades). The point under the finger is the
 * one nearest by x on the drawn line, and it is drawn exactly where the line is. Pure — tested.
 */
export function nearestAt(xs, x) {
  if (!xs?.length || !Number.isFinite(x)) return null;
  let lo = 0; let hi = xs.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] < x) lo = mid; else hi = mid; }
  return Math.abs(xs[lo] - x) <= Math.abs(xs[hi] - x) ? lo : hi;
}
// Round 100: never NaN — a zero or missing first value has no percentage (it showed "NaN%" in red).
export const change = (points) => {
  if (!points || points.length < 2) return null;
  const a = points[0].p; const b = points[points.length - 1].p;
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 ? (b - a) / a : null;
};
