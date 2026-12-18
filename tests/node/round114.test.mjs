/**
 * Round 114 — "Sent · in the mempool feb811…44ce26 −-10.66534 WOW … two similarly looking symbols −-";
 * "Sent · not in a block yet … is it correct? because there is already one confirmation"; "even though
 * I have wownero but in Your holdings it says - instead of number and no usd equivalent"; "look
 * through codebase, remove unnecessary files if present, unnecessary codes, clean, optimize, secure".
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const XW = await import('../../src/services/wallet/xmr/wallet.js');
const ACT = await import('../../src/services/wallet/activity.js');
const PR = await import('../../src/services/wallet/prices.js');

{
  // The person's payment: 13.37 WOW in, 1.337 sent with a 0.01533 fee, 12.01767 back as change.
  const W = (x) => BigInt(Math.round(x * 1e11));
  const base = { ...XW.emptyState(), top: 898747, outputs: [{ tx: 'in1', i: 1, amount: String(W(13.37)), height: 897798, keyImage: 'k1' }] };
  const pending = [{ hash: 'feb811', keyImages: ['k1'], amount: String(W(1.337)), fee: String(W(0.01533)), to: 'WW3y', at: 1 }];
  // In the mempool: its change (back to us) is seen there too.
  const inPool = XW.historyOf({ ...base, pending, pool: { in: [{ tx: 'feb811', amount: String(W(12.01767)) }], out: ['feb811'] } }, 898747);
  const sent = inPool.find(r => r.id === 'feb811');
  assert.equal(sent.dir, 'out');
  assert.equal(sent.amount, W(1.35233), 'what left: the amount and its fee — not minus the change');
  assert.equal(sent.mempool, true);
  // In a block (the scan saw it): the spent output and the change.
  const mined = XW.historyOf({ ...base, top: 898749, pending: [], outputs: [{ ...base.outputs[0], spent: { tx: 'feb811', height: 898748 } }, { tx: 'feb811', i: 0, amount: String(W(12.01767)), height: 898748, keyImage: 'k2' }] }, 898749);
  const m = mined.find(r => r.id === 'feb811');
  assert.equal(m.amount, W(1.35233));
  assert.equal(m.confirmations, 1);
  // Never a "−-": what moved is shown without its sign.
  assert.equal(ACT.absAmount(-5n), 5n); assert.equal(ACT.absAmount(5n), 5n); assert.equal(ACT.absAmount(null), null);
  assert.match(src('src/components/wallet/ActivityList.js'), /fmtAmount\(absAmount\(x\.amount\)/);
  ok('A WOW payment in the mempool: −1.35233 (its amount and fee), not −-10.66534');
}

{
  const t = (k, d, p) => String(d).replace(/\{\{(\w+)\}\}/g, (_, x) => p?.[x] ?? '');
  const row = ACT.xmrItems([{ id: 'feb811', dir: 'out', amount: 1n, height: 898748, confirmations: 1, pending: false }], { decimals: 11, lock: 4 })[0];
  assert.equal(row.pending, true, 'its change waits 4 blocks');
  assert.equal(ACT.pendingWords(row, t), ' · confirming (1/4)', 'in a block — not "not in a block yet"');
  assert.equal(ACT.pendingWords({ dir: 'out', pending: true, block: null }, t), ' · not in a block yet');
  assert.equal(ACT.pendingWords({ dir: 'out', pending: true, mempool: true }, t), ' · in the mempool');
  assert.equal(ACT.pendingWords({ dir: 'in', pending: true }, t), ' · confirming');
  assert.equal(ACT.pendingWords({ dir: 'out', pending: false }, t), '');
  ok('A sent payment with one confirmation says "confirming (1/4)"');
}

{
  // Neroswap's price marked stale (or counted from no market) is still its price — shown, rough.
  assert.deepEqual(PR.neroswapPrice({ priceUsd: 0.00795, stale: true, eligibleVenueCount: 0 }), { usd: 0.00795, change24: null, source: 'neroswap', rough: true });
  const fh = PR.fromHistory([{ t: 1, p: 0.01 }, { t: 2, p: 0.012 }]); assert.equal(fh.usd, 0.012); assert.ok(Math.abs(fh.change24 - 0.2) < 1e-9);
  assert.equal(PR.fromHistory([]), null);
  const now = Date.now();
  const market = (u) => {
    if (u.endsWith('/history/pairs')) return { ok: true, json: async () => ({ bySource: { cexswap: ['WOW-USDT'] } }) };
    if (u.includes('/api/v1/history?')) return { ok: true, json: async () => ({ candles: [{ time: Math.floor((now - 20 * 60000) / 1000), close: 0.008 }, { time: Math.floor((now - 5 * 60000) / 1000), close: 0.01 }] }) };
    return null;
  };
  // The price endpoint answers: its price, with the markets' change over the day.
  const a = await PR.spotPrices(['wownero'], true, async (u) => market(u) || { ok: true, json: async () => ({ priceUsd: 0.009, eligibleVenueCount: 1 }) });
  assert.equal(a.wownero.usd, 0.009);
  assert.ok(a.wownero.change24 > 0.2 && a.wownero.change24 < 0.3, JSON.stringify(a));
  // It does not (rate limit, an error): the markets' last price — never "—" while there is one.
  const b = await PR.spotPrices(['wownero'], true, async (u) => market(u) || { ok: false, status: 429 });
  assert.equal(b.wownero.usd, 0.01);
  assert.equal(b.wownero.rough, true);
  ok('WOW in Your holdings: Neroswap’s price (stale too), else its markets’ last price; the day’s change from the markets');
}

{
  // The cleanup: files nothing reached (not the app, the tests or the scripts) are gone, and the lint
  // now refuses unused imports and variables — the 159 found were removed.
  for (const f of ['src/services/wsService.js', 'src/services/llm/index.js', 'src/services/llm/providers/registry.js', 'src/components/ui/AnchoredMenu.js',
    'src/components/brand/NoiseClouds.js', 'src/features/assistants/hostGuess.js', 'src/store/slices/providersSlice.js', 'scripts/migrate-to-namespaced.js']) {
    assert.ok(!fs.existsSync(`${root}/${f}`), f);
  }
  // Round 125: the lint is ESLint 10's flat config (it tracks JSX names itself — no React plugin, whose
  // peer range stopped at ESLint 9 and broke `npm ci`).
  const lint = src('scripts/eslint.config.mjs');
  assert.match(lint, /'no-unused-vars': \['error'/);
  assert.match(lint, /'no-undef': 'error'/);
  // The proxies screen keeps only what it shows.
  const ps = src('src/screens/settings/PrivacyScreen.js');
  assert.doesNotMatch(ps, /ProxyEditor|api\.ipify\.org|saveKey/);
  // Dependencies: the lockfile has the fixed versions (cross-spawn, ws, zod, terser).
  const lock = JSON.parse(src('package-lock.json')).packages;
  const v = (n) => Object.entries(lock).filter(([k]) => k.endsWith(`node_modules/${n}`)).map(([, x]) => x.version);
  const ge = (a, b) => { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return true; };
  for (const x of v('cross-spawn')) assert.ok(!x.startsWith('7.0.') || ge(x, '7.0.5'), `cross-spawn ${x}`);
  for (const x of v('ws')) assert.ok(!x.startsWith('7.') || ge(x, '7.5.14'), `ws ${x}`);
  for (const x of v('zod')) assert.ok(!x.startsWith('4.') || ge(x, '4.6.6'), `zod ${x}`);
  ok('Cleanup: unreached files gone, unused code removed (and refused from now on), fixed dependency versions');
}
