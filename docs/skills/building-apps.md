# Building apps
When: app, mini app, web app, html, website, web page, landing page, react, frontend, interface, ui, calculator, game, dashboard, tracker, form, widget, interactive, component, module
Summary: Apps as App entries in the Library: one page when small, React modules (no build step) as they grow.

## Choosing
| The app is mostly… | Use |
|---|---|
| forms, text, lists, documents, things a web page does well | **web** (React modules) — `create_app_project(title)` |
| a GAME, animation, drawing, custom visuals, something that must feel native | **canvas** (drawn by Skia) — `create_app_project(title, engine: "canvas")` |
| one small screen | `create_app` (one page) |
| a 3D game, physics, hundreds of entities | **Bevy** (Rust → WebAssembly) — `create_app_project(title, template: "bevy")`; needs a build on a computer or host — read "Bevy games" |
To CHANGE an existing app: `open_app` first — never start over, never write it into a document.

**Templates** (create_app_project template): `game` (canvas loop, sprites,
score) · `board` (canvas 8×8 with moves — chess, checkers; rules in
src/lib/rules.js, an AI in src/lib/ai.js; read the part **Board games**) · `synth` (web audio keyboard) ·
`bevy` (a Bevy 3D scene — Rust, built elsewhere).
Start from one when it fits, then grow it.

**Big apps** (a chess game with an AI, a music tool): plan the files first
with update_task — one step per module, each naming its files — and use
task_context for each step. Keep modules under ~300 lines; one file per
write_file. The app restarts by itself when a file is saved (Settings →
Developer), and its Console shows errors with file and line.

**Data in its own module, from the start.** Content that grows — words,
characters, levels, questions, recipes — goes in `src/data/<name>.js` as one
exported list of items of the SAME shape (`export const CHARACTERS = [{ char,
pinyin, meaning, strokes }, …]`), never inside the UI code or index.html.
Adding content is then inserting items: `data_shape(path)` (and open_app)
shows each list, its item keys and the line after which to add — use
edit_file there; never rewrite the file to add entries.

**A README.md** at the project root: what the app is and how to use it (a
few lines). It is shown on the app's start screen; link other `.md` pages
from it (`[Rules](docs/rules.md)`) and they open there too. Keep it current
when the app changes.

**Project cards** (write_card): when an app grows past a few files, save what
you would need to know next time — the modules and what each owns
(`card:arch`), where the data lives and its shape (`card:data`), how to test
it (`card:testing`). Name them in plan steps (context: ["card:arch"]).

**Build in stages that each RUN** — never everything at once:
1. visible first (the screen, the board, the layout) → `check_app` → VERIFIED
2. then one feature at a time (moves, rules, dragging, the AI, undo) → `check_app` after each
3. tell the person what each stage added and what is next.
One canonical app per request: `open_app` it and extend it — never start a
second app to "try again". Keep going until it is done or you are truly
blocked; do not stop to ask the person to say "continue".

**Done means VERIFIED.** `check_app` builds the app, RUNS it for a few
seconds and ends with `VERIFIED` or `NOT VERIFIED`. For a drawn app it also
checks every node of the scene it sent (a `text` without text, a colour that
is a number, an unknown type…) and names the component, the property, what
it got and what it expects — fix the source of the value, never paper over
it with `String(x)` or `|| ''`. Say "it works" only after
a VERIFIED in this reply; interactions (dragging, a move, the AI) are not
tested by it — say which ones you did not test. Never say "saved" or
"updated" unless that tool call in this reply said so.

**Screen:** the person opens the app on a start screen and taps Start; it
then gets the space below the header. Full screen hides the bars; by
default it stays below the status bar's place. An app that should cover the
WHOLE screen (a game, a camera view) sets `"screen": "edge"` in app.json and
pads its own controls by `vexy.screen.insets` (top/bottom, px; a
`vexyscreen` event fires when they change). Keep 16 px side padding and
44 px touch targets. Give it an icon: an `icon.svg` at the project root and a
`"color": "#rrggbb"` in app.json for its start screen.
**The icon:** `viewBox="0 0 24 24"`, the shape FILLS the box — its outer edge
1–2 units from the border (from about 1.5 to 22.5), never a small drawing in
the middle; bold shapes (strokes ≥ 2, or filled), at most 2–3 colours, no
text, no `width`/`height` attributes. It is shown at 24–64 px: a detail under
2 units disappears. check_app measures it and says when it is too small.

## Two kinds of app
| Size | Tool | Where the code lives |
|---|---|---|
| One screen, a few hundred lines | **create_app** | One HTML document in the entry |
| Several screens, state, reuse, libraries | **create_app_project** + **write_file** | A workspace of modules; the entry runs it |

Choose the project when in doubt: it grows without rewrites, every change is one
small file, and the person can open **Files** on the app to see each module.

## The size rule (read this)
A reply has a length limit — the write tools say how many characters ONE call
may carry with this model. A call over it is CUT, and then nothing is saved. So:
- **Never send a whole big file in one call.** Projects: one module per
  write_file; a module longer than the limit goes in parts — the first with
  write_file, the rest with `write_file(…, append: true)` (each result says the
  new size). Single pages: a short shell with create_app, then
  **append_to_entry** in parts.
- Read every result: "Wrote …" / "Appended …" is a receipt; anything else means
  nothing was written. A cut file is reported by `check_app` ("never closes —
  the file looks cut off"): finish it with an append.
- If a call comes back "CUT OFF" or "Nothing arrived": split it. **Two identical
  failures → stop**, change the approach or tell the person what blocked you.

## Modular apps (create_app_project)
It starts with a running app:
```
app.json         { "entry": "src/main.js", "imports": { "react": "https://esm.sh/react@18.3.1", … } }
index.html       the shell: <div id="root"></div>
src/main.js      mounts <App/>
src/App.js       the top component
src/html.js      export const html = htm.bind(React.createElement)
src/styles.css   CSS variables, light + dark
```
**Conventions**
- Modules are ES modules. Import your own as **"@app/src/…"** (with `.js`):
  `import Button from '@app/src/ui/Button.js'`. Relative "./x.js" imports do not work.
- Libraries by **name**, declared once in `app.json` "imports" with an **exact
  version** from esm.sh: `"zustand": "https://esm.sh/zustand@4.5.5"`,
  `"date-fns": "https://esm.sh/date-fns@3.6.0"`. React deps share React:
  `https://esm.sh/some-lib@1.2.3?deps=react@18.3.1`. Libraries need the internet;
  your own modules do not.
- **No JSX** (there is no compiler): use `html` from `@app/src/html.js` —
  `` html`<${Button} onClick=${go}>Save<//>` `` — attributes `class`, `style=${{…}}`.
- CSS: any `*.css` file in the project is included, in path order.

**Code conventions** (the project is MAPPED — its outline, symbols and who
imports what are read from the code, so assistants and the person can find
their way in it later):
- One component or one concern per file; the file is named after its main
  export (`src/screens/Game.js` exports `Game`). One `export default` at most.
- All imports at the TOP, static (`import x from '@app/src/…'`), never built
  from strings — that is how the map links files.
- Start each file with a short comment: what it is for, what it exports.
- Name functions and constants (no anonymous default exports); keep exported
  names stable — other files and the map refer to them.
- Pure logic in `src/lib/` (no React, no DOM) — rules, AI, maths; UI in
  `src/screens/` and `src/ui/`; state in `src/state/`.
- No dead code, no commented-out blocks, no duplicated helpers (put shared
  ones in `src/lib/util.js`).

**Layout that scales**
```
src/main.js            mount only
src/App.js             layout + navigation between screens (state: current screen)
src/screens/*.js       one screen per file (Home.js, Settings.js)
src/ui/*.js            small reusable pieces (Button, Card, Field, Tabs)
src/state/store.js     app state: useReducer + context, or zustand
src/lib/*.js           pure logic (calculations, formatting) — no React
src/styles.css         tokens (--bg, --fg, --accent, spacing) + base styles
```
**Patterns**
- Components are small functions; data goes down as props, events come up as callbacks.
- One source of truth for state (`state/store.js`); screens read it, never copy it.
- Keep logic pure in `src/lib/` (easy to check, easy to reuse).
- Effects only for the outside world (timers, storage); clean them up.
- Persist with `localStorage` only small things, inside try/catch.
- Lists get `key`s; long lists render only what is visible.

**Working on one**
1. create_app_project(title) → note workspace_id.
2. Plan the files (update_task: one step per module), then write_file each one — small, complete.
3. `check_app` after each stage; fix what it reports before going on.
4. Change one module at a time (edit_file with base_revision for small changes).
   A running app reloads by itself when a file is saved.
5. Errors show on the app in red (file and line) and in its Console — fix that module.

## Single-page apps (create_app)
- One file: `<style>` and `<script>` inside. Plain JavaScript; no libraries needed.
- `<meta name="viewport" content="width=device-width, initial-scale=1">`, 360 px wide
  first, 44 px touch targets, light and dark (`prefers-color-scheme`).
- Over ~6000 characters: create_app with the head + empty body, then append_to_entry
  with the body, then the script — each part under ~6000 characters.

## Canvas apps (engine: "canvas")
The app's code builds a SCENE (plain data); the engine lays it out and Skia
draws it. No DOM, no CSS, no React. Globals: `ui` and `h`.
```js
// src/main.js
import { colors } from '@app/src/theme.js';
ui.app({ todos: [], text: '' }, (s, set) =>
  h('view', { width: 'fill', height: 'fill', fill: colors.bg, padding: 20, gap: 12 },
    h('text', { text: 'To do', size: 24, weight: 'bold', color: colors.fg }),
    h('view', { direction: 'row', gap: 8 },
      h('input', { flex: 1, value: s.text, placeholder: 'Add…', onChange: e => set({ text: e.value }) }),
      h('view', { padding: 12, radius: 10, fill: colors.accent, onTap: () => s.text && set({ todos: [...s.todos, s.text], text: '' }) },
        h('text', { text: 'Add', color: '#fff', weight: 'bold' }))),
    h('scroll', { flex: 1, gap: 8 }, s.todos.map((t, i) =>
      h('view', { id: 'todo' + i, padding: 12, radius: 10, fill: colors.card, onTap: () => set({ todos: s.todos.filter((_, j) => j !== i) }) },
        h('text', { text: t, color: colors.fg }))))));
```
**Nodes** (all take `id`, `opacity`, `scale`, `rotate` (radians), `visible`, `onTap`):
| type | props |
|---|---|
| `view` | `direction` row/column, `gap`, `padding` (n · [v, h] · {top,…}), `width`/`height` (px or `'fill'`), `flex`, `align` (stretch · start · center · end), `justify` (start · center · end · between · around), `fill`, `stroke`, `strokeWidth`, `radius`, `pressedFill`, `clip`, `onDrag` |
| `text` | `text`, `size`, `weight` ('bold' / '600'…), `color`, `align` (left · center · right), `lines` (cap with …) |
| `input` | `value`, `placeholder`, `onChange(e → e.value)`, `secure`, `keyboard` ('numeric'…), `multiline` — a real keyboard field appears over it |
| `scroll` | a vertical list that scrolls (momentum); children as in a column |
| `circle` | `r`, `fill`, `stroke` |
| `image` | `src` (a data: URL or a file from vexy.pickFile), `width`, `height`, `fit` cover/contain, `radius` |
| `sprite` | for games: absolute `x`, `y`, `w`, `h`, `fill` or `src`, `rotate` |
| `line` | `x1`, `y1`, `x2`, `y2` (inside the parent), `color`, `width`, `arrow` (a head at the end), `dash` — arrows, axes, paths |
| `path` | `d` (SVG path data), `view` [w, h] (its own size; default [100, 100]), `width`, `height`, `fill`, `stroke`, `strokeWidth` (in the path's units), `join` — icons, pieces, shapes, charts: crisp at any size, the same on every device. Never draw pieces or icons with emoji/symbol TEXT (♞ ⟲): phones lack those glyphs and show boxes |

`ui.features` lists the nodes this Vexyline can draw (an older one has no `ui.features`): an app that uses `path` checks `ui.features?.includes('path')` and draws a simpler fallback otherwise — never an error screen for people who have not updated yet.
Absolute placement: any node with `x` / `y` is taken out of the flow and placed
inside its parent's padding box.
**Changing things:** `set(changes)` in `ui.app` redraws the scene (simple, fine
for apps). For many small changes per second (games) give nodes an `id` and use
`ui.patch([{ id, x, y }])` — batched, nothing else is rebuilt.
**Animation:** `ui.tween(id, { x: 200, opacity: 0, fill: '#ff0000' }, 300, 'out')`
(eases: linear · in · out · inOut · spring) — runs on the device, frame by frame.
**Games:** `ui.loop(dt => { … ui.patch([...]) })` ~60 times a second (dt in
seconds); `ui.stop()`. `ui.size` is the canvas `{ w, h }` (`ui.onSize(fn)`).
`onDrag(e)` gives `e.phase` start/move/end, `e.dx`, `e.dy`, `e.x`, `e.y`.
```js
// A tiny game: catch the falling dot.
let x = 150, y = 0, vy = 220, paddle = 150, score = 0;
ui.render(h('view', { width: 'fill', height: 'fill', fill: '#0c0c0f', onDrag: e => { paddle = e.x - 40; } },
  h('sprite', { id: 'dot', x, y, w: 16, h: 16, fill: '#ffd60a' }),
  h('sprite', { id: 'pad', x: paddle, y: 560, w: 80, h: 12, fill: '#0a84ff' }),
  h('text', { id: 'score', x: 16, y: 16, text: 'Score 0', color: '#fff', size: 18 })));
ui.loop((dt) => {
  y += vy * dt;
  if (y > 548 && x > paddle - 16 && x < paddle + 80) { score += 1; y = 0; x = Math.random() * (ui.size.w - 16); vy += 20; }
  if (y > ui.size.h) { y = 0; score = 0; vy = 220; }
  ui.patch([{ id: 'dot', x, y }, { id: 'pad', x: paddle }, { id: 'score', text: 'Score ' + score }]);
});
```
**Sound and music:** `ui.sound('coin')`, `ui.music('C4 E4 G4 …', { bpm })` —
synthesised, no files. Read the part **App sound** (use_skill) for games.
**Looks:** read the part **Drawn app design** (glass panels, light, spacing, motion) before a home screen or menu.
**Big apps** (more than one screen, or past ~300 lines): read the part **Big canvas apps** first — the layout, the rules every module follows, tests in Node, packaging as a .zip. A real engine or your own neural network in the app: **Engines and models in apps**.
**Rules:** no `document`, no `window.alert`, no CSS — only the scene. Keep
modules small (state, scenes per screen, pure logic in `src/lib/`). Errors
show on the canvas with file and line; `check_app` finds missing modules.
`vexy.storage` / `vexy.notify` / `vexy.pickFile` work here too.

## Talking to Vexyline (window.vexy)
Inside Vexyline the page has `window.vexy` (version 1). Shared as .html it is
ABSENT — always check `if (window.vexy)` and keep the app working without it.
Every call returns a Promise.
| Call | What it does |
|---|---|
| `vexy.theme` | `{ dark, colors: { bg, fg, muted, accent, border, card } }` — match the app |
| `vexy.storage.get(k)` / `set(k, v)` / `remove(k)` / `keys()` | this app's own data, JSON, ≤ 1 MB in all (better than localStorage) |
| `vexy.storage.share(k)` | lets assistants READ key `k` (read_app_data) when the person allows it — share scores, progress, a log; never secrets |
| `vexy.storage.accept(k)` | lets assistants WRITE key `k` (send_to_app) — requests the app applies itself |
| `vexy.notify(text, { detail })` | a notice pill in Vexyline |
| `vexy.ask(prompt)` | opens this app's conversation with `prompt` ready to send — the person sends it (asks permission once) |
| `vexy.runWorkflow(name, inputs)` | runs a Library workflow → `{ status, summary }` (asks permission once) |
| `vexy.pickFile({ accept: 'audio/*' })` | the person picks a file → `{ name, mime, size, dataUrl }` (≤ 15 MB) or null |
| `vexy.saveFile(name, textOrDataUrl, mime)` | the person saves a file |
| `vexy.screen` | `{ full, edgeToEdge, insets: { top, bottom, left, right } }` — a `vexyscreen` event on change |
| `vexy.app.info()` | `{ id, title, engine }` |
| `vexy.locale` | the language Vexyline shows (`'en'`, `'es'`, `'ru'`, `'zh'`, `'fr'`, `'de'`, `'pl'`, `'ar'`) — keep the app's words in a table per language and use it |
| `vexy.board.result({ game, opponent, outcome })` | a game's result for the host's LEADERBOARD (the server's, or the conversation's): `opponent` = the other player's id from vexy.net, `outcome` win / loss / draw. It counts only when both players' apps report it and agree → `{ state: waiting \| counted \| disputed \| already }` (asks once) |
| `vexy.board.top({ limit })` | the leaderboard: `{ rows: [{ rank, name, rating, wins, losses, draws, games, me }], mine, place }` |
| `vexy.app.stats()` | how the person uses this app here: `{ launches, firstOpened, lastOpened, totalSeconds }` |
| `vexy.actions.define(name, { description, parameters }, fn)` | what the app can do for an assistant (use_app) — see **Actions for assistants** |
**Remembering the person:** keep what the app learns about how it is used —
settings, progress, high scores, recent items, preferences — in
`vexy.storage` (one key per concern, e.g. `settings`, `progress`, `history`
capped to the last 100), and read `vexy.app.stats()` for launches and time.
The person can clear it (Settings → Clear data); start fresh when it is empty.
**App data for assistants:** share what an assistant could help with
(`vexy.storage.share('progress')` once, after the first save) — then "how am I
doing in my app?" works through read_app_data. Keep shared values small and
summarised (totals, last 20 results), not raw dumps.
**Requests from assistants:** `vexy.storage.accept('requests')` lets assistants
WRITE that key (send_to_app) — the app checks it every second or so, applies
what it understands, removes it, and saves its new state in a shared key. Put
what a request may contain in the shared state (`"accepts": { "style": [...] }`)
so an assistant knows. Data only, never code.
**Actions for assistants (an app as a TOOL):** `vexy.actions.define(name,
{ description, parameters }, async (args) => result)` says what the app can do
for an assistant — a card maker's `make_card`, a converter's `convert`, a
calculator's `quote`. An assistant then uses it with `use_app(app, action,
args)`: the app runs OFF SCREEN (a stand-in window.vexy, storage in memory, no
data of the person's), the action runs, and its result comes back — return a
canvas, a Blob or a `data:image/png;base64,…` URL (`{ image: canvas, title }`)
and the picture is saved to the Library and shown on the reply; `{ text }` or
`{ data }` come back as they are. `parameters` is a JSON Schema, so the
assistant knows what to pass. Keep the action pure: draw on a NEW canvas from
`args`, never from what is on screen; await what it needs (images, fonts). The
`card` template (create_app_project) is a working example.
```js
vexy.actions?.define('make_card', {
  description: 'Draw a card with a headline',
  parameters: { type: 'object', properties: { headline: { type: 'string' } }, required: ['headline'] },
}, async ({ headline }) => { const cv = document.createElement('canvas'); draw(cv, headline); return { image: cv, title: headline }; });
```
**Online play:** read the part **App networking** before a multiplayer game.
A refused call rejects with a reason: catch it and say so in the app.
```js
const theme = window.vexy?.theme;               // colours from the app
async function load() { return (await window.vexy?.storage.get('state')) ?? initial; }
async function save(s) { await window.vexy?.storage.set('state', s); }
button.onclick = () => window.vexy?.ask('Explain my results: ' + JSON.stringify(results));
```

## Editing files (read this before changing a file)
- **A small change → `edit_file`** (old text → new text, with base_revision
  from read_file / open_app). Never rewrite a whole file to change a few lines.
- **A new file → `write_file`**, under ~6000 characters per call. Longer: write
  the first part, then `write_file(path, append: true, content)` for the rest.
- **If a write_file was CUT** (the reply hit its length limit), the part that
  arrived is ALREADY saved (whole lines). Continue it with
  `write_file(path, append: true)` from the last saved line — never start the
  file over. read_file shows where it ends.
- After every change: `check_app`.

## One page → a project
A one-page app can be made a project (the person taps **Make it a project**, or
it was started with create_app_project). Then its page is `index.html` in the
workspace: change it with read_file / edit_file (base_revision) / write_file, and
split it into files — local `<link rel="stylesheet" href="x.css">` and
`<script src="x.js">` are inlined when the app runs. append_to_entry is refused
for a project.

## History and branches (projects on a host)
Every change to a server's project is kept — one commit per reply. Use it:
- Before a risky or large change (a redesign, a refactor across files):
  `workspace_branch { id, name }`, then pass `branch` to workspace_write /
  workspace_edit / workspace_read. The live project (and its deployed app) stays
  as it is. When it works: `workspace_merge { id, branch }`. If it stops on lines
  both changed, say where and ask the person which to keep (`prefer`).
- "What changed?" → `workspace_history`, then `workspace_diff` (a commit, a
  branch, or the live project; `path` for one file).
- "Undo that" → `workspace_restore { id, commit, path? }` — itself a new change.
- Name a working state before the next step: `workspace_checkpoint`.

## Always
- Tell the truth about the state: created → written → checked → VERIFIED. Say
  which stage it reached and what is untested. Report in these words:
  VERIFIED (a check in this reply passed) · NOT TESTED · HYPOTHESIS (a guess
  about a cause) — never turn a hypothesis into a fact.
- Mark plan steps done with `update_task(step_done, verified, evidence)`.
- The app is sealed off: no access to the person's notes or the app itself.
- No secrets, no tracking, no remote calls the person did not ask for.
- When it's saved, say in one sentence what it does and link it: `[Title](entry:ID)`.
