/**
 * Round 168 — readable faint text in every theme: the hint colour (textGhost: timestamps, footnotes, "last
 * seen") read at 2.7:1 on cards in seven of eight themes — now at least 3:1 everywhere, still fainter than
 * secondary text; Arctic's accent (its links and buttons) was 2.4:1 on its page — sky-600 now (3.5:1;
 * white on its buttons 4.1:1, was 2.8); Arctic's warning amber ("~changed", "taken back") was 2.7:1 — amber-700 now.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const lum = (hex) => { const h = hex.replace('#', ''); const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const themes = {};
for (const f of fs.readdirSync(`${root}/src/theme/themes`).filter(x => x.endsWith('.js'))) {
  themes[f.replace(/\.js$/, '')] = (await import(`../../src/theme/themes/${f}`)).default;
}
assert.ok(Object.keys(themes).length >= 8, 'every theme');

{
  for (const [id, th] of Object.entries(themes)) {
    const c = th.colors;
    for (const bg of ['bgBase', 'bgElevated']) {
      assert.ok(ratio(c.textGhost, c[bg]) >= 3, `${id}: textGhost on ${bg} ${ratio(c.textGhost, c[bg]).toFixed(2)}`);
      assert.ok(ratio(c.textSecondary, c[bg]) >= 4.5, `${id}: textSecondary on ${bg}`);
      assert.ok(ratio(c.textPrimary, c[bg]) >= 7, `${id}: textPrimary on ${bg}`);
    }
    assert.ok(ratio(c.textGhost, c.bgElevated) < ratio(c.textSecondary, c.bgElevated), `${id}: hints stay fainter than secondary text`);
  }
  ok('every theme: hints ≥ 3:1, secondary text ≥ 4.5:1, text ≥ 7:1 — on the page and on cards');
}

{
  const a = themes.arctic.colors;
  assert.equal(a.accent, '#0284C7');
  assert.ok(ratio(a.accent, a.bgBase) >= 3.5 && ratio('#FFFFFF', a.accent) >= 4, 'links on the page; white on its buttons');
  for (const [id, th] of Object.entries(themes)) assert.ok(ratio(th.colors.accent, th.colors.bgBase) >= 3.5, `${id}: accent ${ratio(th.colors.accent, th.colors.bgBase).toFixed(2)}`);
  for (const [id, th] of Object.entries(themes)) for (const k of ['danger', 'warning', 'online']) assert.ok(ratio(th.colors[k], th.colors.bgElevated) >= 3, `${id}: ${k} on cards ${ratio(th.colors[k], th.colors.bgElevated).toFixed(2)}`);
  ok('the accent reads as a link in every theme (Arctic was 2.4:1); status colours ≥ 3:1 as text');
}
