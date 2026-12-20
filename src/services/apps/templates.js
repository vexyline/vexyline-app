/**
 * Starting points for bigger apps (create_app_project template). Each is a
 * small, working, MODULAR project an assistant grows file by file:
 *
 *   game    canvas · a loop, sprites, a score (src/main.js, src/lib/world.js)
 *   board   canvas · an 8×8 board with drag-to-move pieces (chess, checkers…)
 *           — the rules go in src/lib/rules.js, an engine/AI in src/lib/ai.js
 *   synth   web · a keyboard that plays notes (Web Audio), React + htm
 *   card    web page · a text card maker that is also a TOOL (vexy.actions 'make_card' — use_app)
 *   bevy    Bevy (Rust → WebAssembly) · a 3D scene with a tap — for games
 *           that need 3D, physics, many entities; built on a computer or
 *           the host (server/agent-worker/bevy-build.mjs), skills bevy-*
 */
import { scaffoldFiles, scaffoldCanvasFiles } from './buildApp';
import { scaffoldBevyFiles } from './bevy';
import { CARD_MAKER_HTML } from './templates/cardMaker';

const theme = (files) => files['src/theme.js'];

function game(title) {
  const base = scaffoldCanvasFiles(title);
  return {
    'app.json': base['app.json'],
    'src/theme.js': theme(base),
    'src/lib/world.js': `// Pure game state and rules — no drawing here (easy to test, easy to change).
export function newWorld(w, h) {
  return { w, h, x: w / 2, y: 0, vy: 220, paddle: w / 2 - 40, score: 0, best: 0 };
}

export function step(s, dt) {
  s.y += s.vy * dt;
  const padY = s.h - 90;
  if (s.y + 16 >= padY && s.y < padY + 12 && s.x + 16 > s.paddle && s.x < s.paddle + 80) {
    s.score += 1; s.best = Math.max(s.best, s.score); s.y = 0; s.x = Math.random() * (s.w - 16); s.vy += 20;
  }
  if (s.y > s.h) { s.y = 0; s.score = 0; s.vy = 220; }
  return s;
}
`,
    'src/main.js': `import { colors } from '@app/src/theme.js';
import { newWorld, step } from '@app/src/lib/world.js';

let s = null;
function scene() {
  return h('view', { width: 'fill', height: 'fill', fill: colors.bg, onDrag: (e) => { if (s) s.paddle = Math.max(0, Math.min(s.w - 80, e.x - 40)); } },
    h('sprite', { id: 'dot', x: s.x, y: s.y, w: 16, h: 16, radius: 8, fill: '#ffd60a' }),
    h('sprite', { id: 'pad', x: s.paddle, y: s.h - 90, w: 80, h: 12, radius: 6, fill: colors.accent }),
    h('text', { id: 'score', x: 16, y: 16, text: 'Score 0', color: colors.fg, size: 18, weight: 'bold' }));
}
// Start when the canvas size is known; then only PATCH what moves.
ui.onSize(({ w, h: height }) => {
  s = newWorld(w, height);
  ui.render(scene());
  ui.loop((dt) => {
    step(s, dt);
    ui.patch([{ id: 'dot', x: s.x, y: s.y }, { id: 'pad', x: s.paddle, y: s.h - 90 }, { id: 'score', text: 'Score ' + s.score + '   Best ' + s.best }]);
  });
});
`,
  };
}

function board(title) {
  const base = scaffoldCanvasFiles(title);
  return {
    'app.json': base['app.json'],
    'src/theme.js': theme(base),
    'src/lib/board.js': `// The board as data: 8×8, each square null or a piece { kind, side }.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

export function fromFen(fen) {
  return fen.split('/').map(row => {
    const out = [];
    for (const ch of row) {
      if (/\\d/.test(ch)) for (let i = 0; i < +ch; i++) out.push(null);
      else out.push({ kind: ch.toLowerCase(), side: ch === ch.toUpperCase() ? 'w' : 'b' });
    }
    return out;
  });
}
export const glyph = (p) => GLYPH[p.kind];
export function move(b, from, to) {
  const next = b.map(r => r.slice());
  next[to.r][to.c] = next[from.r][from.c];
  next[from.r][from.c] = null;
  return next;
}
`,
    'src/lib/rules.js': `// Which moves are allowed. Start simple (anything onto an empty or enemy
// square); add each piece's rules here, one function per piece.
export function canMove(board, from, to) {
  const p = board[from.r][from.c];
  const t = board[to.r][to.c];
  return !!p && (!t || t.side !== p.side) && !(from.r === to.r && from.c === to.c);
}
`,
    'src/main.js': `import { colors } from '@app/src/theme.js';
import { fromFen, START, glyph, move } from '@app/src/lib/board.js';
import { canMove } from '@app/src/lib/rules.js';

ui.app({ board: fromFen(START), pick: null }, (s, set) => {
  const size = Math.min(ui.size.w || 360, (ui.size.h || 640) - 120);
  const cell = Math.floor(size / 8);
  const tap = (r, c) => () => {
    if (!s.pick) { if (s.board[r][c]) set({ pick: { r, c } }); return; }
    const to = { r, c };
    set(canMove(s.board, s.pick, to) ? { board: move(s.board, s.pick, to), pick: null } : { pick: null });
  };
  const squares = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = s.board[r][c];
    const picked = s.pick && s.pick.r === r && s.pick.c === c;
    squares.push(h('view', { id: 'sq' + r + c, x: c * cell, y: r * cell, width: cell, height: cell, justify: 'center', align: 'center',
      fill: picked ? colors.accent : (r + c) % 2 ? '#769656' : '#eeeed2', onTap: tap(r, c) },
      p ? h('text', { text: glyph(p), size: cell * 0.7, color: p.side === 'w' ? '#ffffff' : '#000000', align: 'center' }) : null));
  }
  return h('view', { width: 'fill', height: 'fill', fill: colors.bg, padding: 12, gap: 12, align: 'center' },
    h('text', { text: '${String(title).replace(/['\\\\]/g, '')}', size: 20, weight: 'bold', color: colors.fg }),
    h('view', { width: cell * 8, height: cell * 8 }, squares));
});
`,
  };
}

function synth(title) {
  const base = scaffoldFiles(title);
  return {
    ...base,
    'src/lib/audio.js': `// Web Audio: one context, a short envelope per note.
let ctx = null;
export function play(freq, ms = 400) {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + ms / 1000 + 0.05);
}
export const noteFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);
`,
    'src/App.js': `import { html } from '@app/src/html.js';
import { play, noteFreq } from '@app/src/lib/audio.js';

const KEYS = [60, 62, 64, 65, 67, 69, 71, 72];
const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];

export default function App() {
  return html\`<main style=\${{ padding: 20 }}>
    <h1>${String(title).replace(/[`$\\\\]/g, '')}</h1>
    <div style=\${{ display: 'flex', gap: 6 }}>
      \${KEYS.map((k, i) => html\`<button key=\${k} onClick=\${() => play(noteFreq(k))}
        style=\${{ flex: 1, height: 160, fontSize: 18, borderRadius: 10 }}>\${NAMES[i]}</button>\`)}
    </div>
  </main>\`;
}
`,
  };
}

const bevy = (title) => scaffoldBevyFiles(title);
const card = (title) => ({ 'index.html': CARD_MAKER_HTML.replace('<title>Card maker</title>', `<title>${String(title || 'Card maker').replace(/[<&]/g, '')}</title>`) });
export const TEMPLATES = { game, board, synth, card, bevy };
export function templateFiles(name, title) {
  const f = TEMPLATES[name];
  return f ? f(title) : null;
}
