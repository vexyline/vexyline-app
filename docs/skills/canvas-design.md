# Drawn app design
When: design, look, style, beautiful, modern, glass, glassy, frosted, premium, wow, polish, animation, animate, smooth, ui design, menu, home screen, canvas app design, skia design, high tech
Summary: How a drawn (canvas / Skia) app looks like Vexyline — glass panels over soft light, spacing, type, motion — with the exact nodes that make it.
Parent: Building apps

A drawn app has no CSS, blur or gradients: the look is built from **translucent fills, hairline edges and layered light**. Done well it reads as frosted glass. The helpers below are complete — copy them.

## The palette
Start from `window.vexy.theme.colors` (bg, fg, muted, accent, card, border) and keep them; add glass on top:
```js
// src/theme.js
export const glass = { panel: '#ffffff0b', edge: '#ffffff1c', sheen: '#ffffff07', press: '#ffffff1a', orbs: ['#7c8cff', '#b38cff', '#3ddc97'] };
```
Colours are `#rrggbb` or `#rrggbbaa` — the last two digits are the alpha (`0b` ≈ 4 %, `1c` ≈ 11 %, `80` = 50 %).

## Light behind the glass (orbs)
One hard circle looks like a target. A soft light is MANY faint rings — 18 circles at alpha `04` give a smooth fall:
```js
const RINGS = Array.from({ length: 18 }, (_, j) => 1 - j * 0.045);
const orb = (i, cx, cy, r) => h('view', { id: 'orb' + i, x: cx - r, y: cy - r, width: r * 2, height: r * 2 },
  ...RINGS.map(k => h('circle', { x: r - r * k, y: r - r * k, r: r * k, fill: glass.orbs[i] + '04' })));
```
Two or three orbs, large (half the screen wide), off the edges. Let them drift: every 6 s `ui.tween('orb0', { x, y }, 5800, 'inOut')` a few dozen px — the page breathes; it costs nothing between tweens. Never `ui.loop` for decoration (it runs 60 times a second, draining the battery).

## Glass panels and buttons
```js
const card = (props, ...kids) => h('view', { width: 'fill', radius: 22, fill: glass.panel, stroke: glass.edge, strokeWidth: 1, clip: true, ...props }, ...kids);
const button = (text, onTap, o = {}) => h('view', { radius: 16, fill: o.primary ? colors.accent : glass.panel, stroke: o.primary ? '#ffffff40' : glass.edge, strokeWidth: 1, pressedFill: glass.press, onTap, clip: true, flex: o.flex, width: o.flex ? undefined : 'fill' },
  h('view', { x: 0, y: 0, width: 'fill', height: 24, fill: o.primary ? '#ffffff1c' : glass.sheen }),   // the sheen: light on the upper half
  h('view', { padding: [15, 16], align: 'center' }, h('text', { text, size: 15.5, weight: '600', color: o.primary ? '#fff' : colors.fg })));
```
- ONE primary (accent) action per screen; the rest glass.
- `clip: true` on anything with a sheen or children at its edges (the sheen follows the radius).
- `pressedFill` on every tappable thing — feedback is part of the look.

## Layout
- The page: a root `view` (`width/height: 'fill'`, `fill: colors.bg`, `clip: true`), the orbs as absolute children, then ONE content column on top: `h('view', { x: 0, y: 0, width: 'fill', height: 'fill', padding: { top: 16 + insets.top, right: 16, bottom: 16 + insets.bottom, left: 16 }, gap: 14 })`. Insets from `vexy.screen.insets`.
- Children in a column are as wide as their content: give rows, buttons and cards `width: 'fill'`, or they bunch in the middle.
- Spacing: 16 at the edges, 14 between blocks, 8–10 inside a row. Radius: 22 cards, 16 buttons, 12 inner panels.
- `padding` is a number, `[vertical, horizontal]` or `{ top, right, bottom, left }` — not three values.
- A row of equal buttons: each `flex: 1`. A small icon button: no width, short padding.
- Size from `ui.size` (`ui.onSize(() => set({}))` re-lays out); it is `{ w: 0, h: 0 }` until the host tells it — always fall back (`ui.size.w || 360`).

## Type
Hierarchy by size and weight, never by many colours: a small accent label in capitals (11.5, 700), a big title (28–34, bold), values (22–24, bold), body 15, hints 12–13.5 in `colors.muted`. Section titles: capitals, 11.5, muted.

## Motion
- Moves and changes: `ui.tween(id, { x, y }, 140–180, 'out')`, THEN `set(...)` (the scene is redrawn after the glide). Give moving things a stable `id`.
- Appear / disappear: opacity and scale 0.96 → 1 in 160 ms, `'out'`.
- Sounds: `ui.sound('tap')` for a move, `'pop'` for a capture, `'coin'` for a win — short and rare.

## Lines and arrows
`h('line', { x1, y1, x2, y2, color, width, arrow: true, dash })` — inside its parent's padding box; `arrow: true` puts a head at (x2, y2). For a board's arrows, a chart's axes, a path in a game. Shorten an arrow so it starts and ends inside its squares.

## Check it
`check_app` reports scene problems (a bad colour, an unknown prop) with the node's path. Look at the result: a screen that looks empty at the bottom wants its content centred, or a list of recent things there.


## Icons and pieces are paths
Draw every icon, game piece and symbol as a `path` (SVG path data in its own view box) — never as a text glyph (♔ ⟲ ★): many phones and browsers have no font with those characters and draw empty boxes, and emoji fonts recolour them. One path for the shape (fill + stroke), a second for detail lines (stroke only). Keep the data in one module (`src/shapes.js`) so a look can change the colours without touching the shapes.
