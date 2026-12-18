/**
 * A MODULAR app (an App entry backed by a workspace) → one HTML page the
 * web view can run, with no build step:
 *
 *   index.html          the shell (a <div id="root">, styles, meta) — optional
 *   app.json            { "imports": { "react": "https://esm.sh/react@18.3.1", … } }
 *                       libraries by exact version (optional)
 *   src/main.js         the entry module (or "entry" in app.json)
 *   src/**\/*.js, *.css  more modules and styles
 *
 * Modules import each other as "@app/src/…" (bare specifiers, so an import
 * map can resolve them), and libraries by name ("react", "htm"). Every module
 * becomes a data: URL in one import map; CSS files are inlined as <style>.
 * Pure (strings in, string out) — the tests run it as it is.
 */
import { RUNTIME_JS } from '../../../packages/vexy-canvas/src/runtime';
import { bevyPaths, bevyShell } from './bevy';

const DEFAULT_SHELL = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>App</title></head><body><div id="root"></div></body></html>`;

const b64 = (s) => {
  // UTF-8 → base64 without Buffer (Hermes has btoa for latin-1 only).
  const bytes = unescape(encodeURIComponent(String(s)));
  return typeof btoa === 'function' ? btoa(bytes) : Buffer.from(bytes, 'latin1').toString('base64');
};

/** The modules a project has (paths ending in .js / .mjs), the CSS, and the rest. */
export function splitProject(files) {
  const js = {}; const css = []; let shell = null; let manifest = {};
  for (const [path, text] of Object.entries(files || {})) {
    const p = String(path).replace(/^\.?\//, '');
    if (/\.(m?js)$/i.test(p)) js[p] = String(text);
    else if (/\.css$/i.test(p)) css.push([p, String(text)]);
    else if (p === 'index.html') shell = String(text);
    else if (p === 'app.json') { try { manifest = JSON.parse(text) || {}; } catch { manifest = { error: 'app.json is not valid JSON' }; } }
  }
  return { js, css: css.sort((a, b) => a[0].localeCompare(b[0])), shell, manifest };
}

/**
 * A PAGE project (no app.json, no src/main.js — e.g. a one-page app made a
 * project): index.html as it is, with its local <link rel="stylesheet"> and
 * <script src> inlined from the project's files.
 */
function buildPage(files, shell) {
  const problems = [];
  const get = (ref) => {
    const p = String(ref || '').replace(/^\.?\//, '').split(/[?#]/)[0];
    return Object.prototype.hasOwnProperty.call(files, p) ? String(files[p]) : null;
  };
  const local = (u) => !/^(https?:|data:|\/\/)/i.test(String(u || ''));
  let html = shell.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const href = (/href=["']([^"']+)["']/i.exec(tag) || [])[1];
    if (!href || !local(href)) return tag;
    const t = get(href);
    if (t == null) { problems.push(`${href} is not in the project.`); return tag; }
    return `<style data-file="${href}">${t.replace(/<\/style/gi, '<\\/style')}</style>`;
  });
  html = html.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, a, src, b) => {
    if (!local(src)) return tag;
    const t = get(src);
    if (t == null) { problems.push(`${src} is not in the project.`); return tag; }
    return `<script${a}${b} data-file="${src}">${t.replace(/<\/script/gi, '<\\/script')}</script>`;
  });
  return { html, entry: 'index.html', modules: 0, problems };
}

/** → { html, entry, modules: n, problems: [], engine: 'web' | 'canvas' | 'bevy', screen: 'edge' | null, color } */
export function buildAppHtml(files) {
  const r0 = buildAppHtmlInner(files);
  const { manifest } = splitProject(files);
  // app.json may ask for the whole screen ("screen": "edge") and give the app a colour.
  const r = { ...r0, screen: manifest.screen === 'edge' ? 'edge' : null, color: /^#[0-9a-f]{6}$/i.test(manifest.color || '') ? manifest.color : null };
  if (manifest.engine === 'bevy') {
    // A BEVY game: no modules to bundle — the page loads its .wasm from the
    // project (appPage writes it there; services/apps/bevy.js).
    const paths = bevyPaths(manifest);
    return { ...r, problems: (r0.problems || []).filter(p => !/^No entry module/.test(p)), engine: 'bevy', bevy: { ...paths, crate: manifest.crate || null, version: manifest.bevy || null }, html: bevyShell({ title: manifest.title || 'Game', ...paths, color: r.color || '#000000' }) };
  }
  if (manifest.engine !== 'canvas') return { ...r, engine: 'web' };
  // A CANVAS app: the same modules, plus the runtime (vexy.ui) before them —
  // this page only runs the logic; Skia draws what it sends.
  const html = /<head[^>]*>/i.test(r.html)
    ? r.html.replace(/<head[^>]*>/i, m => `${m}\n<script>${RUNTIME_JS.replace(/<\/script/gi, '<\\/script')}</script>`)
    : `<script>${RUNTIME_JS}</script>\n${r.html}`;
  return { ...r, html, engine: 'canvas' };
}

function buildAppHtmlInner(files) {
  const { js, css, shell, manifest } = splitProject(files);
  const modular = Object.keys(files || {}).some(p => p.replace(/^\.?\//, '') === 'app.json') || js['src/main.js'] != null || js['main.js'] != null;
  if (!modular && shell) return buildPage(files || {}, shell);
  const problems = [];
  if (manifest.error) problems.push(manifest.error);
  const entry = String(manifest.entry || (js['src/main.js'] != null ? 'src/main.js' : js['main.js'] != null ? 'main.js' : Object.keys(js)[0] || ''));
  if (!entry || js[entry] == null) problems.push('No entry module: add src/main.js (or "entry" in app.json).');
  const imports = { ...(manifest.imports || {}) };
  for (const [p, text] of Object.entries(js)) imports[`@app/${p}`] = `data:text/javascript;base64,${b64(text)}`;
  const head = [
    `<script type="importmap">${JSON.stringify({ imports }).replace(/</g, '\\u003c')}</script>`,
    ...css.map(([p, t]) => `<style data-file="${p}">${t.replace(/<\/style/gi, '<\\/style')}</style>`),
    // Errors show on the page (a white screen tells nobody anything).
    `<script>window.addEventListener('error',function(e){var d=document.createElement('pre');d.style.cssText='color:#e5484d;white-space:pre-wrap;font:12px monospace;padding:12px';d.textContent=(e.message||'Error')+(e.filename?'\\n'+e.filename+':'+e.lineno:'');document.body.appendChild(d);});</script>`,
  ].join('\n');
  const boot = entry ? `<script type="module">import "@app/${entry}";</script>` : '';
  let html = shell || DEFAULT_SHELL;
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${head}\n</head>`) : `${head}\n${html}`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${boot}\n</body>`) : `${html}\n${boot}`;
  return { html, entry, modules: Object.keys(js).length, problems };
}

/** A new CANVAS app (engine: canvas): state + a view function, drawn by Skia. */
export function scaffoldCanvasFiles(title = 'App') {
  const t = String(title).replace(/[`$\\]/g, '');
  return {
    'app.json': JSON.stringify({ entry: 'src/main.js', engine: 'canvas', imports: {} }, null, 2),
    'src/theme.js': "// Colours from Vexyline (window.vexy.theme), with fallbacks outside it.\nconst t = (window.vexy && window.vexy.theme && window.vexy.theme.colors) || {};\nexport const colors = {\n  bg: t.bg || '#0c0c0f', fg: t.fg || '#f0efe8', muted: t.muted || '#9a9a9a',\n  accent: t.accent || '#0a84ff', card: t.card || '#1a1a1f', border: t.border || '#2a2a30',\n};\n",
    'src/main.js': `import { colors } from '@app/src/theme.js';\n\n// ui.app(initialState, view): view(state, set) returns the scene; set(changes) redraws.\nui.app({ count: 0 }, (s, set) => h('view', { width: 'fill', height: 'fill', fill: colors.bg, padding: 24, gap: 16, justify: 'center', align: 'center' },\n  h('text', { text: '${t}', size: 26, weight: 'bold', color: colors.fg, align: 'center' }),\n  h('text', { text: 'Tapped ' + s.count + ' times', size: 16, color: colors.muted, align: 'center' }),\n  h('view', { width: 180, padding: 14, radius: 14, fill: colors.accent, pressedFill: '#00000033', onTap: () => set({ count: s.count + 1 }) },\n    h('text', { text: 'Tap', size: 17, weight: 'bold', color: '#ffffff', align: 'center' })),\n));\n`,
  };
}

/** The files a new modular app starts with (React + htm, no build step). */
export function scaffoldFiles(title = 'App') {
  return {
    'app.json': JSON.stringify({
      entry: 'src/main.js',
      imports: {
        react: 'https://esm.sh/react@18.3.1',
        'react-dom/client': 'https://esm.sh/react-dom@18.3.1/client',
        htm: 'https://esm.sh/htm@3.1.1',
      },
    }, null, 2),
    'index.html': `<!doctype html><html><head><meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>${String(title).replace(/</g, '')}</title></head>\n<body><div id="root"></div></body></html>`,
    'src/styles.css': ':root { --bg:#fff; --fg:#111; --muted:#666; --accent:#0a84ff; }\n@media (prefers-color-scheme: dark) { :root { --bg:#0c0c0f; --fg:#f0efe8; --muted:#9a9a9a; } }\nhtml, body { margin:0; background:var(--bg); color:var(--fg); font:16px system-ui, sans-serif; }\n#root { min-height:100vh; }\n',
    'src/html.js': "import React from 'react';\nimport htm from 'htm';\n/** JSX-like templates without a compiler: html`<div class=${x}>…</div>` */\nexport const html = htm.bind(React.createElement);\n",
    'src/App.js': `import { useState } from 'react';\nimport { html } from '@app/src/html.js';\n\nexport default function App() {\n  const [n, setN] = useState(0);\n  return html\`<main style=\${{ padding: 24 }}>\n    <h1>${String(title).replace(/[`$\\]/g, '')}</h1>\n    <button onClick=\${() => setN(n + 1)}>Tapped \${n} times</button>\n  </main>\`;\n}\n`,
    'src/main.js': "import { createRoot } from 'react-dom/client';\nimport { html } from '@app/src/html.js';\nimport App from '@app/src/App.js';\n\ncreateRoot(document.getElementById('root')).render(html`<${App} />`);\n",
  };
}
