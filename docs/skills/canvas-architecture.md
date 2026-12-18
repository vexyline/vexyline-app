# Big canvas apps
When: big app, large app, complex app, architecture, structure, conventions, project layout, modules, skia app, canvas app architecture, scale, refactor app, many screens, game architecture, app tests, package app, zip app, app.json
Summary: How to structure a LARGE drawn (canvas / Skia) app so it stays fast, testable and easy to change — the layout, the rules every module follows, tests that run anywhere, and packaging it as a .zip.
Parent: Building apps

Small canvas apps are one `src/main.js`. Past ~300 lines, or with more than one screen, build it like this. It is the shape of **Vexyline Chess** (~3000 lines, a separate app imported as its `.zip`) — when the person has it, `open_app` it and read it before you start.

## The layout
```
app.json            { "title", "entry": "src/main.js", "engine": "canvas", "imports": {} }
README.md           what it is, how to use it, what assistants may send it, how it is tested
src/main.js         screens + state: ui.app(state, view) and the handlers — no rules, no maths
src/theme.js        colours from vexy.theme + glass (read "Drawn app design")
src/looks.js        LOOKS as data (themes, skins, piece sets) — a new look is one more entry
src/<scene>.js      one file per complex drawing (board.js, chart.js, map.js): data in → nodes out
src/lib/*.js        PURE logic: no ui, no h, no window — rules, state changes, maths, parsing, formats
src/lib/net.js      the ONLY file that talks to vexy.net (see "App networking")
src/lib/store.js    the ONLY file that talks to vexy.storage (keys, versions, caps)
tests/run.mjs       runs the tests in Node: maps @app/ to the folder, a tiny ui/h/vexy stub
tests/*.test.mjs    plain assert tests of src/lib (and a smoke test of the screens)
```
Imports are always `@app/src/...` — the same path in Vexyline and in the tests.

## Rules every module follows
1. **Pure core, thin shell.** Everything that can be wrong (rules, scores, parsing, time maths) lives in `src/lib` as functions `(data) → data`. `main.js` only wires taps to those functions and state to scenes. Then the core is tested without a screen.
2. **State is plain data.** One object in `ui.app`; never keep the truth in a node. Save it with a version: `{ v: 2, ... }` and migrate old versions when you load (`if (s.v === 1) …`).
3. **Actions, not mutations,** for anything shared or recorded: `{ type: 'move', … }` → `check(state, action, by)` (why not, or null) → `apply(state, action)`. The same functions run for your own taps, other players and replays.
4. **Scenes are functions** `(state, size) → node`. Compute sizes from `ui.size` (and `vexy.screen.insets`) — never fixed pixels for the whole layout. A board, chart or map takes the largest square/area left after the bars.
5. **Fast paths for motion.** `set()` rebuilds the scene: fine for taps. Anything that moves every frame uses ids + `ui.patch`, `ui.tween`, `ui.loop`. Keep one scene under ~2000 nodes; draw grids and charts with `line` / `sprite`, not one view per pixel.
6. **Looks are data.** Colours, sizes, shapes of pieces/cards/tiles come from `looks.js` entries; the scene reads `look.x`. The person picks one (saved as `look`); an assistant can send one.
7. **Text the person sees** is in one place per screen, short, and says what happens. Errors say what to do next.
8. **Nothing secret, nothing remote by surprise.** Downloads (engines, models, fonts) only after the person chooses the feature, from a fixed https address, and say so on screen. Never `eval` data, never run code an assistant sends.
9. **Storage is small and capped.** One key per concern (`settings`, `progress`, `history` last 100, `stats`). ≤ 1 MB in all.
10. **Delete what a change replaces.** No dead screens, unused helpers or old copies — every file is reachable from `main.js` or a test.

## The tests (they run in Node, without Vexyline)
```js
// tests/run.mjs — node tests/run.mjs. Copies src/ to a temp folder as .mjs with "@app/src/…" imports
// made absolute (Node then loads them as modules), gives a tiny ui/h stub, and runs the tests.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
for (const rel of walk('src').filter(f => f.endsWith('.js'))) {
  const to = path.join(tmp, rel.replace(/\.js$/, '.mjs')); fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/'@app\/(src\/[^']+)\.js'/g, (m, p) => `'${pathToFileURL(path.join(tmp, p)).href}.mjs'`));
}
globalThis.ui = { app() {}, render() {}, patch() {}, tween() {}, loop() {}, stop() {}, size: { w: 390, h: 800 }, onSize() {} };
globalThis.h = (type, props, ...kids) => ({ type, props: props || {}, children: kids.flat().filter(Boolean) });
globalThis.SRC = pathToFileURL(path.join(tmp, 'src')).href;   // tests: await import(`${SRC}/lib/rules.mjs`)
for (const f of fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.mjs'))) await import(pathToFileURL(path.join(root, 'tests', f)).href);
fs.rmSync(tmp, { recursive: true, force: true });
```
Test the core hard (every rule, edge cases, a long random game that never breaks); smoke-test each screen (`view(state)` returns nodes without throwing, for an empty, a normal and a finished state). Tell the person how many passed — VERIFIED only for what ran.

## Building it with an assistant (big projects)
1. Write the plan as steps (update_task): core modules first, each with its tests; then scenes; then screens; then online/assistant features.
2. One module per write_file, ≤ ~6000 characters (append for more). `check_app` after each.
3. Run the tests on a machine when one is connected (Commands): `node tests/run.mjs`.
4. Look at it: open the app; fix layout at 360 px wide and on a computer.
5. Package: the project's files as a `.zip` with `app.json` at the top (or in one folder). Importing a zip with `app.json` (engine + title) makes it an App; importing again with the same title updates it.

## Parts to read when the app needs them
- **Drawn app design** — the glass look, light, spacing, motion.
- **App networking** — playing together, safe turns.
- **App sound** — effects and music.
- **Board games** — rules/match/evaluation/marks for board games.
- **Engines and models in apps** — Stockfish, your own neural networks (ONNX), training them on a machine.
