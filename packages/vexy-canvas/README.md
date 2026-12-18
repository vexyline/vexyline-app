# vexy-canvas

A small engine core for apps and games drawn on a canvas. **No renderer, no
framework, no platform code** — it turns a scene tree into a display list, and
pointer input into events. Renderers (Skia in Vexyline, a 2D canvas in a
browser) only draw the list.

```js
import { createEngine } from 'vexy-canvas';
const eng = createEngine({ measureText: (text, style) => ({ width, height }) });
eng.setSize(390, 700);
eng.render({ type: 'view', padding: 16, gap: 8, children: [
  { type: 'text', text: 'Hello', size: 22, weight: 'bold' },
  { type: 'view', id: 'btn', fill: '#0a84ff', radius: 10, padding: 12, onTap: 'go',
    children: [{ type: 'text', text: 'Tap', color: '#fff' }] },
] });
const { list } = eng.frame(performance.now());     // draw `list`
eng.pointer('down', x, y, t); eng.pointer('up', x, y, t);  // → [{ type: 'tap', id: 'btn', handler: 'go' }]
```

* **Nodes:** view, text, input, circle, image, scroll, sprite.
* **Layout:** column / row, gap, padding, width / height (number, `'fill'`),
  flex, align (start · center · end · stretch), justify (start · center · end ·
  between · around), absolute `x` / `y`.
* **Changes:** `render(tree)` replaces the scene, `patch([{ id, ...props }])`
  changes nodes, `tween(id, props, ms, ease)` animates numbers and colours.
* **Display list ops:** `rect`, `circle`, `text`, `image`, `save`/`restore`
  (opacity, clip, transform). See `src/display.js`.

Tests: `node --test packages/vexy-canvas/test` (no dependencies).
