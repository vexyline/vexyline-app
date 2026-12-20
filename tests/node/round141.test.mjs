/**
 * Round 141 — the long run goes on (18 Dec): an empty Library asks the built-in assistant to make
 * something (its room opens with the request started, for you to finish).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const e = src('src/components/notebook/NotebookEmpty.js');
  assert.match(e, /\{!!onAsk && \(/);
  assert.match(e, /notebook\.empty\.ask/);
  const n = src('src/screens/notebook/NotebookScreen.js');
  assert.match(n, /x\.id === 'assistant_brand'/);
  assert.match(n, /dispatchDraft\(setDraft\(\{ roomId: room\.id, text: tr\('notebook\.empty\.askDraft'/, 'the request started in the composer, not sent');
  assert.ok(n.indexOf("const tr = useTranslation();") < n.indexOf('const askBrand'), 'defined after the translator it uses');
  ok('an empty Library: Ask Vexy to make something → its room, the request started for you to finish');
}

{
  // ── the language file starts downloading with the page (beside the 8.7 MB bundle) ──
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const W = require(`${process.cwd()}/scripts/build-web-locales.js`);
  const js = W.preloadScript({ ru: '/locales/ru.0123456789ab.json' });
  const fetched = [];
  const fake = (u) => { fetched.push(u); return Promise.resolve({ ok: true, json: async () => ({ common: {} }) }); };
  const win = { fetch: fake };
  new Function('window', 'localStorage', 'navigator', 'fetch', js)(win, { getItem: () => null }, { language: 'ru-RU' }, fake);
  assert.deepEqual(fetched, ['/locales/ru.0123456789ab.json'], 'the browser\'s language, at once');
  assert.equal(win.__vxLocale.code, 'ru');
  const f2 = []; const fake2 = (u) => { f2.push(u); return Promise.resolve({ ok: false }); };
  new Function('window', 'localStorage', 'navigator', 'fetch', js)({ fetch: fake2 }, { getItem: () => 'en' }, { language: 'ru' }, fake2);
  assert.deepEqual(f2, [], 'a language chosen before wins (English: nothing to fetch)');
  assert.match(src('public/index.html'), /<script src="\/locales\/preload\.js"><\/script>/);
  const i = src('src/i18n/index.js');
  assert.match(i, /window\.__vxLocale\?\.code === code \? window\.__vxLocale\.data : null/, 'the app takes the early fetch instead of a second one');
  assert.match(i, /if \(REMOTE\) \{ try \{ globalThis\.localStorage\?\.setItem\('vx\.lang', c\);/);
  ok('the web page fetches its language while the app downloads (the one chosen before, else the browser\'s) — one request, used by the app');
}
